(function (root) {
  'use strict';
  const General = (root.General = root.General || {});

  class SciencePanel {
    constructor(container, callbacks = {}) {
      this.container = container;
      this.onAllocationChanged = callbacks.onAllocationChanged || (() => {});
      this.engine = null;
      this._updating = false;
      this._build();
    }

    _build() {
      let rowsHtml = '';
      for (let i = 0; i < General.kScienceCount; i++) {
        rowsHtml += `
          <div class="science-row">
            <div>
              <div class="science-name">${General.GameData.scienceTrackName(i)}</div>
              <div class="muted">${General.GameData.scienceTrackDescription(i)}</div>
            </div>
            <div class="science-lvl" id="sci-lvl-${i}">Lv 1</div>
            <div class="progress-bar">
              <div class="progress-fill" id="sci-fill-${i}" style="width:0%;"></div>
              <div class="progress-text" id="sci-bar-txt-${i}">0 / 95</div>
            </div>
            <input type="range" id="sci-slider-${i}" min="0" max="100" step="1" />
            <div class="science-pct" id="sci-pct-${i}">0%</div>
            <div class="science-rate" id="sci-rate-${i}">+0.0/yr</div>
          </div>
        `;
      }

      this.container.innerHTML = `
        <div class="row-between">
          <div id="sci-summary"></div>
          <button type="button" id="sci-btn-equalize" class="btn">Equalize (100%)</button>
        </div>

        <div class="group-box">
          <div class="group-title">Research Tracks (Allocations automatically balance to 100%)</div>
          <div class="science-list">
            ${rowsHtml}
          </div>
        </div>
      `;

      const $ = (id) => this.container.querySelector('#' + id);
      this.summaryEl = $('sci-summary');
      this.tracks = [];

      for (let i = 0; i < General.kScienceCount; i++) {
        const slider = $(`sci-slider-${i}`);
        this.tracks.push({
          lvl: $(`sci-lvl-${i}`),
          fill: $(`sci-fill-${i}`),
          barTxt: $(`sci-bar-txt-${i}`),
          slider,
          pct: $(`sci-pct-${i}`),
          rate: $(`sci-rate-${i}`),
        });

        slider.addEventListener('input', () => {
          if (this._updating || !this.engine) return;
          this.engine.setScienceAllocation(this.engine.playerNationId(), i, Number(slider.value));
          this.refresh();
          this.onAllocationChanged();
        });
      }

      $('sci-btn-equalize').addEventListener('click', () => {
        if (!this.engine) return;
        this.engine.equalizeScienceAllocation(this.engine.playerNationId());
        this.refresh();
        this.onAllocationChanged();
      });
    }

    setEngine(engine) {
      this.engine = engine;
      this.refresh();
    }

    refresh() {
      if (!this.engine) return;
      this._updating = true;

      const n = this.engine.playerNation();
      const ptsPerTurn = General.Economy.sciencePointsPerTurn(n);
      this.summaryEl.innerHTML =
        `<strong>Scientists:</strong> ${n.scientists} &nbsp;•&nbsp; ` +
        `<strong>Research Output:</strong> ${ptsPerTurn.toFixed(1)} pts/year &nbsp;•&nbsp; ` +
        `<strong>Total Science Level:</strong> ${General.nationTotalScienceLevel(n)}`;

      for (let i = 0; i < General.kScienceCount; i++) {
        const lvl = n.science.level[i];
        const req = General.Economy.sciencePointsRequiredForNextLevel(lvl);
        const cur = Math.trunc(n.science.points[i]);
        const alloc = n.science.allocation[i];
        const rate = ptsPerTurn * (alloc / 100.0);
        const pctFill = req > 0 ? General.clamp((cur / req) * 100, 0, 100) : 100;

        const t = this.tracks[i];
        t.lvl.textContent = `Lv ${lvl}`;
        t.fill.style.width = `${pctFill.toFixed(1)}%`;
        t.barTxt.textContent = `${Math.min(cur, req)} / ${req}`;
        t.slider.value = String(alloc);
        t.pct.textContent = `${alloc}%`;
        t.rate.textContent = `+${rate.toFixed(1)}/yr`;
      }

      this._updating = false;
    }
  }

  General.SciencePanel = SciencePanel;
})(typeof globalThis !== 'undefined' ? globalThis : window);
