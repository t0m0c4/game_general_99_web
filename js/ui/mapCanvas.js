(function (root) {
  'use strict';
  const General = (root.General = root.General || {});

  class MapCanvas {
    constructor(canvas, tooltipEl, callbacks = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.tooltipEl = tooltipEl;
      this.onNationClick = callbacks.onNationClick || (() => {});
      this.onNationDoubleClick = callbacks.onNationDoubleClick || (() => {});

      this.engine = null;
      this.selectedNationId = 0;
      this.hoveredNationId = -1;
      this.themeMode = 'dark';
      this.showArrows = true;

      this._bindEvents();
      this._resizeObserver = new ResizeObserver(() => this.render());
      this._resizeObserver.observe(canvas.parentElement);
    }

    setEngine(engine) {
      this.engine = engine;
      this.render();
    }

    setSelectedNation(nationId) {
      this.selectedNationId = nationId;
      this.render();
    }

    setThemeMode(mode) {
      this.themeMode = mode;
      this.render();
    }

    setShowArrows(show) {
      this.showArrows = show;
      this.render();
    }

    refresh() {
      this.render();
    }

    _computeMapRect(width, height) {
      if (!this.engine) return { x: 8, y: 8, w: Math.max(10, width - 16), h: Math.max(10, height - 16) };
      const mw = this.engine.map().width();
      const mh = this.engine.map().height();
      if (mw <= 0 || mh <= 0) return { x: 0, y: 0, w: width, h: height };

      const availW = Math.max(20, width - 20);
      const availH = Math.max(20, height - 34);
      const cellSize = Math.min(availW / mw, availH / mh);
      const w = cellSize * mw;
      const h = cellSize * mh;
      return {
        x: (width - w) * 0.5,
        y: (height - 14 - h) * 0.5,
        w,
        h,
      };
    }

    _nationAtPoint(clientX, clientY) {
      if (!this.engine) return -1;
      const rect = this.canvas.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      const mapRect = this._computeMapRect(rect.width, rect.height);
      if (px < mapRect.x || py < mapRect.y || px >= mapRect.x + mapRect.w || py >= mapRect.y + mapRect.h) {
        return -1;
      }
      const map = this.engine.map();
      const gx = Math.floor(((px - mapRect.x) / mapRect.w) * map.width());
      const gy = Math.floor(((py - mapRect.y) / mapRect.h) * map.height());
      return map.cellOwner(gx, gy);
    }

    _bindEvents() {
      this.canvas.addEventListener('mousemove', (e) => {
        const nid = this._nationAtPoint(e.clientX, e.clientY);
        if (nid !== this.hoveredNationId) {
          this.hoveredNationId = nid;
          this.render();
        }
        this._updateTooltip(e, nid);
      });

      this.canvas.addEventListener('mouseleave', () => {
        this.hoveredNationId = -1;
        this.tooltipEl.classList.add('hidden');
        this.render();
      });

      this.canvas.addEventListener('click', (e) => {
        const nid = this._nationAtPoint(e.clientX, e.clientY);
        if (nid >= 0) {
          this.selectedNationId = nid;
          this.onNationClick(nid);
          this.render();
        }
      });

      this.canvas.addEventListener('dblclick', (e) => {
        const nid = this._nationAtPoint(e.clientX, e.clientY);
        if (nid >= 0) {
          this.onNationDoubleClick(nid);
        }
      });
    }

    _updateTooltip(e, nid) {
      if (!this.engine || nid < 0 || nid >= this.engine.nations().length) {
        this.tooltipEl.classList.add('hidden');
        return;
      }
      const n = this.engine.nations()[nid];
      const isNeighbor = this.engine.map().areNeighbors(this.engine.playerNationId(), nid);
      const badge = n.isHuman ? '(You)' : isNeighbor ? '(Border Neighbor)' : '';
      const tipHint = n.isHuman ? '' : '<div class="muted" style="margin-top:3px;"><i>Double-click to order an attack</i></div>';
      const titleColor = General.ThemeHelper.inspectorTitleColor(n, this.themeMode);

      this.tooltipEl.innerHTML =
        `<div><strong style="color:${titleColor}">${this._esc(n.name)}</strong> ${badge}</div>` +
        `<div>Land: ${n.land} | Pop: ${General.nationTotalPopulation(n)}</div>` +
        `<div>Army: ${n.soldiers} soldiers | Generals: ${General.nationAliveGeneralCount(n)}</div>` +
        `<div>Treasury: $${Math.trunc(n.money)} | Science Total: ${General.nationTotalScienceLevel(n)}</div>` +
        tipHint;

      this.tooltipEl.classList.remove('hidden');

      const containerRect = this.canvas.parentElement.getBoundingClientRect();
      const tipW = this.tooltipEl.offsetWidth;
      const tipH = this.tooltipEl.offsetHeight;
      let tx = e.clientX - containerRect.left + 14;
      let ty = e.clientY - containerRect.top + 14;
      if (tx + tipW > containerRect.width - 8) tx = Math.max(8, tx - tipW - 24);
      if (ty + tipH > containerRect.height - 8) ty = Math.max(8, ty - tipH - 24);
      this.tooltipEl.style.left = `${tx}px`;
      this.tooltipEl.style.top = `${ty}px`;
    }

    _esc(s) {
      return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    }

    render() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const width = Math.max(100, parent.clientWidth);
      const height = Math.max(100, parent.clientHeight);
      const dpr = window.devicePixelRatio || 1;

      if (this.canvas.width !== Math.round(width * dpr) || this.canvas.height !== Math.round(height * dpr)) {
        this.canvas.width = Math.round(width * dpr);
        this.canvas.height = Math.round(height * dpr);
      }

      const ctx = this.ctx;
      ctx.save();
      ctx.scale(dpr, dpr);

      const mc = General.ThemeHelper.mapColors(this.themeMode);
      const isBw = this.themeMode === 'bw';

      // Ocean background
      ctx.fillStyle = mc.ocean;
      ctx.fillRect(0, 0, width, height);

      // Subtle latitude/longitude grid
      ctx.strokeStyle = mc.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x < width; x += 40) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
      }
      for (let y = 0; y < height; y += 40) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();

      if (!this.engine) {
        ctx.restore();
        return;
      }

      const map = this.engine.map();
      const nations = this.engine.nations();
      const mw = map.width();
      const mh = map.height();
      const mapRect = this._computeMapRect(width, height);
      const cw = mapRect.w / mw;
      const ch = mapRect.h / mh;

      // Precompute theme-aware fills/patterns for fast cell drawing
      const baseFills = nations.map((n) => General.ThemeHelper.mapFillStyle(ctx, n, this.themeMode, 'base'));
      const darkFills = nations.map((n) =>
        isBw ? baseFills[n.id] : General.ThemeHelper.mapFillStyle(ctx, n, this.themeMode, 'dark')
      );
      const hoverFills = nations.map((n) => General.ThemeHelper.mapFillStyle(ctx, n, this.themeMode, 'hover'));
      const hoverDarkFills = nations.map((n) =>
        isBw ? hoverFills[n.id] : General.ThemeHelper.mapFillStyle(ctx, n, this.themeMode, 'hover-dark')
      );
      const selFills = nations.map((n) => General.ThemeHelper.mapFillStyle(ctx, n, this.themeMode, 'selected'));
      const selDarkFills = nations.map((n) =>
        isBw ? selFills[n.id] : General.ThemeHelper.mapFillStyle(ctx, n, this.themeMode, 'selected-dark')
      );

      // 1. Territory cells with subtle checkerboard shading (and cartographic patterns in B&W / Colorblind)
      for (let y = 0; y < mh; y++) {
        for (let x = 0; x < mw; x++) {
          const owner = map.cellOwner(x, y);
          if (owner < 0 || owner >= nations.length) continue;
          const even = ((x + y) & 1) === 0;
          let fill;
          if (owner === this.hoveredNationId) fill = even ? hoverDarkFills[owner] : hoverFills[owner];
          else if (owner === this.selectedNationId) fill = even ? selDarkFills[owner] : selFills[owner];
          else fill = even ? darkFills[owner] : baseFills[owner];

          ctx.fillStyle = fill;
          ctx.fillRect(mapRect.x + x * cw, mapRect.y + y * ch, cw + 0.65, ch + 0.65);
        }
      }

      // 2. Crisp international & coastal borders
      ctx.strokeStyle = mc.border;
      ctx.lineWidth = isBw ? 2.0 : 1.8;
      ctx.beginPath();
      for (let y = 0; y < mh; y++) {
        for (let x = 0; x < mw; x++) {
          const owner = map.cellOwner(x, y);
          if (owner < 0) continue;
          const lx = mapRect.x + x * cw;
          const ty = mapRect.y + y * ch;
          const rx = lx + cw;
          const by = ty + ch;

          if (map.cellOwner(x, y - 1) !== owner) { ctx.moveTo(lx, ty); ctx.lineTo(rx, ty); }
          if (map.cellOwner(x, y + 1) !== owner) { ctx.moveTo(lx, by); ctx.lineTo(rx, by); }
          if (map.cellOwner(x - 1, y) !== owner) { ctx.moveTo(lx, ty); ctx.lineTo(lx, by); }
          if (map.cellOwner(x + 1, y) !== owner) { ctx.moveTo(rx, ty); ctx.lineTo(rx, by); }
        }
      }
      ctx.stroke();

      // 3. Highlight selected nation outline strongly
      if (
        this.selectedNationId >= 0 &&
        this.selectedNationId < nations.length &&
        nations[this.selectedNationId].alive
      ) {
        const strokeSelection = (col, lw) => {
          ctx.strokeStyle = col;
          ctx.lineWidth = lw;
          ctx.beginPath();
          for (let y = 0; y < mh; y++) {
            for (let x = 0; x < mw; x++) {
              if (map.cellOwner(x, y) !== this.selectedNationId) continue;
              const lx = mapRect.x + x * cw;
              const ty = mapRect.y + y * ch;
              const rx = lx + cw;
              const by = ty + ch;
              if (map.cellOwner(x, y - 1) !== this.selectedNationId) { ctx.moveTo(lx, ty); ctx.lineTo(rx, ty); }
              if (map.cellOwner(x, y + 1) !== this.selectedNationId) { ctx.moveTo(lx, by); ctx.lineTo(rx, by); }
              if (map.cellOwner(x - 1, y) !== this.selectedNationId) { ctx.moveTo(lx, ty); ctx.lineTo(lx, by); }
              if (map.cellOwner(x + 1, y) !== this.selectedNationId) { ctx.moveTo(rx, ty); ctx.lineTo(rx, by); }
            }
          }
          ctx.stroke();
        };
        if (mc.selectionHalo) strokeSelection(mc.selectionHalo, 5.2);
        strokeSelection(mc.selection, 2.8);
      }

      // 4. Arrows (last turn battles + planned player attacks)
      const drawArrow = (fromId, toId, color, dashed, lineWidth) => {
        if (fromId < 0 || toId < 0 || fromId >= nations.length || toId >= nations.length) return;
        const c1 = map.nationCentroid(fromId);
        const c2 = map.nationCentroid(toId);
        const p1x = mapRect.x + c1.x * cw;
        const p1y = mapRect.y + c1.y * ch;
        const p2x = mapRect.x + c2.x * cw;
        const p2y = mapRect.y + c2.y * ch;
        const vx = p2x - p1x;
        const vy = p2y - p1y;
        const len = Math.hypot(vx, vy);
        if (len < 12) return;

        const ux = vx / len;
        const uy = vy / len;
        const sx = p1x + ux * 16;
        const sy = p1y + uy * 16;
        const ex = p2x - ux * 16;
        const ey = p2y - uy * 16;
        const px = -uy;
        const py = ux;

        ctx.save();
        ctx.lineCap = 'round';

        if (mc.arrowHalo) {
          ctx.strokeStyle = mc.arrowHalo;
          ctx.lineWidth = lineWidth + 3.0;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }

        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        if (dashed) ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - ux * 10 + px * 6, ey - uy * 10 + py * 6);
        ctx.lineTo(ex - ux * 10 - px * 6, ey - uy * 10 - py * 6);
        ctx.closePath();
        if (mc.arrowHalo) {
          ctx.strokeStyle = mc.arrowHalo;
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
        ctx.fill();
        ctx.restore();
      };

      if (this.showArrows) {
        const lastBattles = this.engine.lastTurnBattles();
        for (let i = 0; i < lastBattles.length; i++) {
          const bv = lastBattles[i];
          const col = bv.attackerWon ? mc.arrowWon : mc.arrowLost;
          drawArrow(bv.attackerId, bv.defenderId, col, false, bv.attackerWon ? 2.6 : 1.6);
        }

        const player = this.engine.playerNation();
        for (let i = 0; i < player.generals.length; i++) {
          const g = player.generals[i];
          if (g.alive && g.order.type === General.GeneralOrderType.Attack && g.order.targetNationId >= 0) {
            drawArrow(player.id, g.order.targetNationId, mc.arrowPlanned, true, 3.0);
          }
        }
      }

      // 5. Nation badges (name + land/soldiers)
      const nameFont = '700 11.5px "Segoe UI", system-ui, sans-serif';
      const subFont = '500 10px "Segoe UI", system-ui, sans-serif';

      for (let i = 0; i < nations.length; i++) {
        const n = nations[i];
        if (!n.alive) continue;
        const cent = map.nationCentroid(n.id);
        const cx = mapRect.x + cent.x * cw;
        const cy = mapRect.y + cent.y * ch;

        const title = n.isHuman ? `★ ${n.name}` : n.name;
        const sub = `${n.land} L • ${n.soldiers} ⚔`;

        ctx.font = nameFont;
        const w1 = ctx.measureText(title).width;
        ctx.font = subFont;
        const w2 = ctx.measureText(sub).width;

        const bw = Math.max(w1, w2) + 14;
        const bh = 31;
        const bx = cx - bw * 0.5;
        const by = cy - bh * 0.5;

        this._roundRect(ctx, bx, by, bw, bh, 5);
        if (isBw) {
          ctx.fillStyle = n.isHuman ? '#ffffff' : 'rgba(0, 0, 0, 0.88)';
          ctx.fill();
          ctx.strokeStyle = n.isHuman ? '#000000' : '#d0d0d0';
          ctx.lineWidth = n.isHuman ? 2.0 : 1.1;
          ctx.stroke();

          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.font = nameFont;
          ctx.fillStyle = n.isHuman ? '#000000' : '#ffffff';
          ctx.fillText(title, cx, by + 3);

          ctx.font = subFont;
          ctx.fillStyle = n.isHuman ? '#222222' : '#c8c8c8';
          ctx.fillText(sub, cx, by + 17);
        } else {
          ctx.fillStyle = n.isHuman ? 'rgba(12, 22, 36, 0.86)' : 'rgba(12, 16, 24, 0.72)';
          ctx.fill();
          ctx.strokeStyle = n.isHuman ? (this.themeMode === 'colorblind' ? '#F0E442' : '#ffe478') : 'rgba(255, 255, 255, 0.30)';
          ctx.lineWidth = n.isHuman ? 1.6 : 0.9;
          ctx.stroke();

          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.font = nameFont;
          ctx.fillStyle = n.isHuman ? (this.themeMode === 'colorblind' ? '#F0E442' : '#ffeea0') : '#f2f6fc';
          ctx.fillText(title, cx, by + 3);

          ctx.font = subFont;
          ctx.fillStyle = '#c6d4e8';
          ctx.fillText(sub, cx, by + 17);
        }
      }

      // Bottom legend bar
      ctx.font = '500 10.5px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = mc.legendText;
      const arrowLegend = isBw
        ? 'Dashed arrow = planned attack • Solid arrow = last-turn battle'
        : this.themeMode === 'colorblind'
          ? 'Yellow dashed = planned attack • Blue solid = last-turn conquest'
          : 'Yellow dashed = planned attack • Solid red = last-turn conquest';
      ctx.fillText(
        `Click any nation to inspect • Double-click neighbor to attack • ${arrowLegend}`,
        10,
        height - 5
      );

      ctx.restore();
    }

    _roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }
  }

  General.MapCanvas = MapCanvas;
})(typeof globalThis !== 'undefined' ? globalThis : window);
