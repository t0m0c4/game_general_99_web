(function (root) {
  'use strict';
  const General = (root.General = root.General || {});

  class WorldPanel {
    constructor(container, callbacks = {}) {
      this.container = container;
      this.onNationSelected = callbacks.onNationSelected || (() => {});
      this.engine = null;
      this.themeMode = 'dark';
      this._build();
    }

    _build() {
      this.container.innerHTML = `
        <div class="world-split">
          <div class="world-table-box">
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Nation</th>
                    <th class="num">Land</th>
                    <th class="num">Pop</th>
                    <th class="num">Army</th>
                    <th class="num">Treasury</th>
                    <th class="num">Science</th>
                    <th class="num">Gens</th>
                    <th class="num">W/L</th>
                    <th class="num">Score</th>
                  </tr>
                </thead>
                <tbody id="world-tbody"></tbody>
              </table>
            </div>
          </div>

          <div class="world-chart-box">
            <div class="row">
              <strong>Historical Graph:</strong>
              <select id="world-metric-select">
                <option value="0">Territory (Land)</option>
                <option value="1">Population</option>
                <option value="2">Army Size (Soldiers)</option>
                <option value="3">Treasury ($)</option>
                <option value="4">Total Science Level</option>
                <option value="5">Grain Market Price</option>
              </select>
            </div>
            <div class="chart-canvas-wrap">
              <canvas id="history-chart-canvas"></canvas>
            </div>
          </div>
        </div>
      `;

      const $ = (id) => this.container.querySelector('#' + id);
      this.tbody = $('world-tbody');
      this.metricSelect = $('world-metric-select');
      this.chart = new General.ChartCanvas($('history-chart-canvas'));

      this.metricSelect.addEventListener('change', () => {
        this.chart.setMetric(Number(this.metricSelect.value));
      });
    }

    setEngine(engine) {
      this.engine = engine;
      this.chart.setEngine(engine);
      this.refresh();
    }

    setThemeMode(mode) {
      this.themeMode = mode;
      this.chart.setThemeMode(mode);
      this.refresh();
    }

    _esc(s) {
      return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    }

    refresh() {
      if (!this.engine) return;
      const nations = this.engine.nations();
      const order = nations.map((_, i) => i).sort((a, b) => {
        const na = nations[a];
        const nb = nations[b];
        if (na.alive !== nb.alive) return na.alive ? -1 : 1;
        return General.nationTotalScore(nb) - General.nationTotalScore(na);
      });

      this.tbody.innerHTML = '';
      for (let i = 0; i < order.length; i++) {
        const n = nations[order[i]];
        let label = n.name;
        if (n.isHuman) label = `★ ${label}`;
        if (!n.alive) label += ' (Eliminated)';

        const tr = document.createElement('tr');
        if (!n.alive) tr.classList.add('eliminated');
        const dotColor = n.alive ? General.ThemeHelper.displayNationColor(n, this.themeMode) : '#5a606c';

        tr.innerHTML =
          `<td><span class="color-dot" style="background:${dotColor};"></span>${this._esc(label)}</td>` +
          `<td class="num">${n.land}</td>` +
          `<td class="num">${General.nationTotalPopulation(n)}</td>` +
          `<td class="num">${n.soldiers}</td>` +
          `<td class="num">$${Math.trunc(n.money)}</td>` +
          `<td class="num">${General.nationTotalScienceLevel(n)}</td>` +
          `<td class="num">${General.nationAliveGeneralCount(n)}</td>` +
          `<td class="num">${n.totalBattlesWon}/${n.totalBattlesLost}</td>` +
          `<td class="num"><strong>${General.nationTotalScore(n)}</strong></td>`;

        tr.addEventListener('click', () => {
          this.tbody.querySelectorAll('tr').forEach((r) => r.classList.toggle('selected', r === tr));
          this.onNationSelected(n.id);
        });
        this.tbody.appendChild(tr);
      }

      this.chart.refresh();
    }
  }

  General.WorldPanel = WorldPanel;
})(typeof globalThis !== 'undefined' ? globalThis : window);
