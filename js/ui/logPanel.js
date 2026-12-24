(function (root) {
  'use strict';
  const General = (root.General = root.General || {});

  class LogPanel {
    constructor(container) {
      this.container = container;
      this.engine = null;
      this._build();
    }

    _build() {
      this.container.innerHTML = `
        <div class="row">
          <strong>Chronicle Filter:</strong>
          <select id="log-filter-select">
            <option value="0">All Events</option>
            <option value="1">Current Year Only</option>
            <option value="2">Battles &amp; Conquests</option>
            <option value="3">Your Nation Highlights</option>
          </select>
        </div>
        <div id="log-feed" class="log-feed"></div>
      `;

      this.filterSelect = this.container.querySelector('#log-filter-select');
      this.feedEl = this.container.querySelector('#log-feed');
      this.filterSelect.addEventListener('change', () => this.refresh());
    }

    setEngine(engine) {
      this.engine = engine;
      this.refresh();
    }

    _esc(s) {
      return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    }

    refresh() {
      if (!this.engine) return;
      const filter = Number(this.filterSelect.value);
      const curTurn = this.engine.turn();
      const playerId = this.engine.playerNationId();
      const logs = this.engine.logs();

      let html = '';
      for (let i = logs.length - 1; i >= 0; i--) {
        const e = logs[i];
        if (filter === 1 && e.turn !== curTurn) continue;
        if (
          filter === 2 &&
          e.category !== General.LogCategory.Battle &&
          e.category !== General.LogCategory.Eliminated &&
          e.category !== General.LogCategory.Victory
        ) {
          continue;
        }
        if (filter === 3 && e.nationId !== playerId && e.nationId !== -1) continue;

        html += `<div class="log-entry"><span class="log-year">[${e.year}]</span><span class="log-cat-${e.category}">${this._esc(e.text)}</span></div>`;
      }

      if (!html) {
        html = '<div class="muted">No events match this filter yet.</div>';
      }
      this.feedEl.innerHTML = html;
    }
  }

  General.LogPanel = LogPanel;
})(typeof globalThis !== 'undefined' ? globalThis : window);
