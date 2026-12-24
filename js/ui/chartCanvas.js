(function (root) {
  'use strict';
  const General = (root.General = root.General || {});

  class ChartCanvas {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.engine = null;
      this.metric = General.ChartMetric.Land;
      this.themeMode = 'dark';
      this.hoverTurnIdx = -1;

      this._bindEvents();
      this._resizeObserver = new ResizeObserver(() => this.render());
      this._resizeObserver.observe(canvas.parentElement);
    }

    setEngine(engine) {
      this.engine = engine;
      this.render();
    }

    setMetric(metric) {
      this.metric = metric;
      this.render();
    }

    setThemeMode(mode) {
      this.themeMode = mode;
      this.render();
    }

    refresh() {
      this.render();
    }

    _bindEvents() {
      this.canvas.addEventListener('mousemove', (e) => {
        if (!this.engine) return;
        const nPoints = this.engine.grainPriceHistory().length;
        if (nPoints <= 1) return;
        const rect = this.canvas.getBoundingClientRect();
        const leftPad = 60;
        const rightPad = 142;
        const plotW = Math.max(40, rect.width - leftPad - rightPad);
        const rel = (e.clientX - rect.left - leftPad) / plotW;
        if (rel >= 0.0 && rel <= 1.0) {
          this.hoverTurnIdx = General.clamp(Math.round(rel * (nPoints - 1)), 0, nPoints - 1);
        } else {
          this.hoverTurnIdx = -1;
        }
        this.render();
      });

      this.canvas.addEventListener('mouseleave', () => {
        this.hoverTurnIdx = -1;
        this.render();
      });
    }

    _valueAt(nid, idx) {
      const gpHist = this.engine.grainPriceHistory();
      if (this.metric === General.ChartMetric.GrainPrice) return gpHist[idx];
      const nh = this.engine.nationHistory(nid);
      if (idx >= nh.length) return 0;
      const hp = nh[idx];
      switch (this.metric) {
        case General.ChartMetric.Land:       return hp.land;
        case General.ChartMetric.Population: return hp.population;
        case General.ChartMetric.Soldiers:   return hp.soldiers;
        case General.ChartMetric.Money:      return hp.money;
        case General.ChartMetric.Science:    return hp.scienceTotal;
        default: return 0;
      }
    }

    render() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const width = Math.max(120, parent.clientWidth);
      const height = Math.max(120, parent.clientHeight);
      const dpr = window.devicePixelRatio || 1;

      if (this.canvas.width !== Math.round(width * dpr) || this.canvas.height !== Math.round(height * dpr)) {
        this.canvas.width = Math.round(width * dpr);
        this.canvas.height = Math.round(height * dpr);
      }

      const ctx = this.ctx;
      ctx.save();
      ctx.scale(dpr, dpr);

      const cc = General.ThemeHelper.chartColors(this.themeMode);
      const bg = cc.bg;
      const grid = cc.grid;
      const txt = cc.text;

      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      if (!this.engine) {
        ctx.restore();
        return;
      }

      const nations = this.engine.nations();
      const gpHist = this.engine.grainPriceHistory();
      const nPoints = gpHist.length;
      if (nPoints === 0) {
        ctx.restore();
        return;
      }

      const leftPad = 60;
      const rightPad = 142;
      const topPad = 24;
      const bottomPad = 30;
      const plot = {
        x: leftPad,
        y: topPad,
        w: Math.max(40, width - leftPad - rightPad),
        h: Math.max(40, height - topPad - bottomPad),
      };
      const plotRight = plot.x + plot.w;
      const plotBottom = plot.y + plot.h;

      let minVal = 0.0;
      let maxVal = 10.0;
      if (this.metric === General.ChartMetric.GrainPrice) {
        minVal = 2.0;
        maxVal = 18.0;
      } else {
        for (let i = 0; i < nations.length; i++) {
          for (let t = 0; t < nPoints; t++) {
            const v = this._valueAt(i, t);
            if (v < minVal) minVal = v;
            if (v > maxVal) maxVal = v;
          }
        }
        maxVal *= 1.12;
        if (minVal < 0) minVal *= 1.12;
      }
      if (Math.abs(maxVal - minVal) < 1e-6) maxVal = minVal + 10.0;

      ctx.font = '10.5px "Segoe UI", system-ui, sans-serif';

      // Horizontal gridlines & Y labels
      const hSteps = 5;
      for (let i = 0; i <= hSteps; i++) {
        const frac = i / hSteps;
        const y = plotBottom - frac * plot.h;
        const val = minVal + frac * (maxVal - minVal);
        ctx.strokeStyle = grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(plot.x, y);
        ctx.lineTo(plotRight, y);
        ctx.stroke();

        ctx.fillStyle = txt;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        const lbl =
          this.metric === General.ChartMetric.GrainPrice
            ? `$${val.toFixed(1)}`
            : String(Math.round(val));
        ctx.fillText(lbl, plot.x - 7, y);
      }

      // X axis labels
      const xStep = Math.max(1, Math.floor(nPoints / 7));
      for (let t = 0; t < nPoints; t += xStep) {
        const x = nPoints === 1 ? plot.x : plot.x + (plot.w * t) / (nPoints - 1);
        ctx.save();
        ctx.strokeStyle = grid;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(x, plot.y);
        ctx.lineTo(x, plotBottom);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = txt;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(String(General.kStartingYear + 1 + t), x, plotBottom + 6);
      }

      // Plot border
      ctx.strokeStyle = cc.border;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(plot.x, plot.y, plot.w, plot.h);

      const toScreen = (t, val) => ({
        x: nPoints === 1 ? plot.x + plot.w * 0.5 : plot.x + (plot.w * t) / (nPoints - 1),
        y: plotBottom - ((val - minVal) / (maxVal - minVal)) * plot.h,
      });

      const legendIdx = this.hoverTurnIdx >= 0 && this.hoverTurnIdx < nPoints ? this.hoverTurnIdx : nPoints - 1;
      const usePatternedLines = this.themeMode === 'bw' || this.themeMode === 'colorblind';

      if (this.metric === General.ChartMetric.GrainPrice) {
        ctx.strokeStyle = cc.grainLine;
        ctx.lineWidth = 2.6;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let t = 0; t < nPoints; t++) {
          const pt = toScreen(t, gpHist[t]);
          if (t === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();

        ctx.fillStyle = txt;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`Grain: $${gpHist[legendIdx].toFixed(2)}`, plotRight + 10, plot.y + 10);
      } else {
        for (let i = 0; i < nations.length; i++) {
          const n = nations[i];
          const seriesColor = General.ThemeHelper.chartSeriesColor(n, this.themeMode);
          const dash = General.ThemeHelper.chartLineDash(n, this.themeMode);

          ctx.save();
          ctx.strokeStyle = seriesColor;
          ctx.lineWidth = n.isHuman ? 3.2 : 1.9;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          if (dash.length) ctx.setLineDash(dash);
          ctx.beginPath();
          for (let t = 0; t < nPoints; t++) {
            const pt = toScreen(t, this._valueAt(i, t));
            if (t === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          }
          ctx.stroke();
          ctx.restore();

          // End-point marker in B&W / Colorblind mode for extra clarity
          if (usePatternedLines) {
            const lastPt = toScreen(nPoints - 1, this._valueAt(i, nPoints - 1));
            ctx.fillStyle = seriesColor;
            ctx.beginPath();
            if (n.isHuman) {
              ctx.arc(lastPt.x, lastPt.y, 4, 0, Math.PI * 2);
            } else if (i % 3 === 0) {
              ctx.rect(lastPt.x - 3, lastPt.y - 3, 6, 6);
            } else if (i % 3 === 1) {
              ctx.moveTo(lastPt.x, lastPt.y - 4);
              ctx.lineTo(lastPt.x + 4, lastPt.y + 3);
              ctx.lineTo(lastPt.x - 4, lastPt.y + 3);
              ctx.closePath();
            } else {
              ctx.arc(lastPt.x, lastPt.y, 3, 0, Math.PI * 2);
            }
            ctx.fill();
          }
        }

        // Right-side legend
        let ly = plot.y;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < nations.length; i++) {
          const n = nations[i];
          if (ly + 16 > height - 6) break;
          const seriesColor = General.ThemeHelper.chartSeriesColor(n, this.themeMode);
          const dash = General.ThemeHelper.chartLineDash(n, this.themeMode);

          if (usePatternedLines) {
            ctx.save();
            ctx.strokeStyle = seriesColor;
            ctx.lineWidth = n.isHuman ? 3.0 : 2.0;
            if (dash.length) ctx.setLineDash(dash);
            ctx.beginPath();
            ctx.moveTo(plotRight + 8, ly + 8);
            ctx.lineTo(plotRight + 24, ly + 8);
            ctx.stroke();
            ctx.restore();
          } else {
            ctx.fillStyle = seriesColor;
            ctx.fillRect(plotRight + 10, ly + 3, 10, 10);
          }

          ctx.fillStyle = n.isHuman ? cc.playerLabel : txt;
          ctx.font = n.isHuman ? '700 10.5px "Segoe UI", system-ui, sans-serif' : '10.5px "Segoe UI", system-ui, sans-serif';
          const val = Math.trunc(this._valueAt(i, legendIdx));
          const shortName = n.name.length > 8 ? n.name.slice(0, 8) : n.name;
          ctx.fillText(`${shortName} (${val})`, plotRight + 28, ly + 8);
          ly += 18;
        }
      }

      // Hover crosshair
      if (this.hoverTurnIdx >= 0 && this.hoverTurnIdx < nPoints) {
        const x = toScreen(this.hoverTurnIdx, minVal).x;
        ctx.save();
        ctx.strokeStyle = cc.crosshair;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(x, plot.y);
        ctx.lineTo(x, plotBottom);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = txt;
        ctx.font = '600 10.5px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(`Yr ${General.kStartingYear + 1 + this.hoverTurnIdx}`, x, 6);
      }

      ctx.restore();
    }
  }

  General.ChartCanvas = ChartCanvas;
})(typeof globalThis !== 'undefined' ? globalThis : window);
