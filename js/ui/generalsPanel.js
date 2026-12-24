(function (root) {
  'use strict';
  const General = (root.General = root.General || {});

  class GeneralsPanel {
    constructor(container, callbacks = {}) {
      this.container = container;
      this.onOrdersChanged = callbacks.onOrdersChanged || (() => {});
      this.onOpenHireModal = callbacks.onOpenHireModal || (() => {});
      this.onConfirmRetire = callbacks.onConfirmRetire || null;
      this.onNotify = callbacks.onNotify || (() => {});
      this.engine = null;
      this.selectedGenId = -1;
      this._updating = false;
      this._build();
    }

    _build() {
      this.container.innerHTML = `
        <div class="row-between">
          <div id="gen-header"></div>
          <div class="row">
            <button type="button" id="gen-btn-hire" class="btn btn-accent">+ Hire General</button>
            <button type="button" id="gen-btn-retire" class="btn btn-danger">Retire</button>
          </div>
        </div>

        <div class="table-wrap flex-1" style="min-height:150px;">
          <table class="data-table" id="gen-table">
            <thead>
              <tr>
                <th>Name</th>
                <th class="num">Age</th>
                <th class="num">Skill</th>
                <th class="num">Speed</th>
                <th class="num">Mind</th>
                <th class="num">Morale</th>
                <th class="num">Record</th>
                <th>Order</th>
              </tr>
            </thead>
            <tbody id="gen-tbody"></tbody>
          </table>
        </div>

        <div class="group-box">
          <div class="group-title">General Orders</div>
          <div id="gen-selected-name">Select a general to issue orders.</div>

          <div class="row">
            <label for="gen-order-select">Action:</label>
            <select id="gen-order-select" class="flex-1">
              <option value="0">Defend Homeland (slow morale recovery)</option>
              <option value="1">Attack Border Neighbor</option>
              <option value="2">Study at Academy (improves stats)</option>
              <option value="3">Rest &amp; Recuperate (fast morale recovery)</option>
            </select>
          </div>

          <div id="gen-attack-row" class="row hidden" style="flex-wrap:wrap;">
            <label for="gen-target-select">Target:</label>
            <select id="gen-target-select" style="min-width:150px;"></select>
            <label for="gen-troops-slider">Troops:</label>
            <input type="range" id="gen-troops-slider" class="flex-1" min="0" max="100" />
            <input type="number" id="gen-troops-spin" min="0" max="100" step="10" style="width:76px;" />
            <button type="button" id="gen-btn-75" class="btn btn-sm">75%</button>
          </div>

          <div id="gen-study-row" class="row hidden">
            <label for="gen-study-select">Study Focus:</label>
            <select id="gen-study-select" class="flex-1">
              <option value="0">Combat Skill (Mastery)</option>
              <option value="1">Campaign Speed (Land Seized &amp; Initiative)</option>
              <option value="2">Intelligence (Learning &amp; Battle XP)</option>
            </select>
          </div>

          <div id="gen-order-hint" class="muted"></div>
        </div>
      `;

      const $ = (id) => this.container.querySelector('#' + id);
      this.els = {
        header: $('gen-header'),
        hireBtn: $('gen-btn-hire'),
        retireBtn: $('gen-btn-retire'),
        tbody: $('gen-tbody'),
        selectedName: $('gen-selected-name'),
        orderSelect: $('gen-order-select'),
        attackRow: $('gen-attack-row'),
        targetSelect: $('gen-target-select'),
        troopsSlider: $('gen-troops-slider'),
        troopsSpin: $('gen-troops-spin'),
        btn75: $('gen-btn-75'),
        studyRow: $('gen-study-row'),
        studySelect: $('gen-study-select'),
        hint: $('gen-order-hint'),
      };

      this.els.orderSelect.addEventListener('change', () => {
        if (this._updating) return;
        this._applyEditorToGeneral();
      });
      this.els.targetSelect.addEventListener('change', () => {
        if (this._updating) return;
        this._applyEditorToGeneral();
      });
      this.els.studySelect.addEventListener('change', () => {
        if (this._updating) return;
        this._applyEditorToGeneral();
      });
      this.els.troopsSlider.addEventListener('input', () => {
        if (this._updating) return;
        this._updating = true;
        this.els.troopsSpin.value = this.els.troopsSlider.value;
        this._updating = false;
        this._applyEditorToGeneral();
      });
      this.els.troopsSpin.addEventListener('input', () => {
        if (this._updating) return;
        const v = General.clamp(Math.trunc(Number(this.els.troopsSpin.value) || 0), 0, Number(this.els.troopsSpin.max));
        this._updating = true;
        this.els.troopsSlider.value = String(v);
        this._updating = false;
        this._applyEditorToGeneral();
      });
      this.els.btn75.addEventListener('click', () => {
        const avail = Number(this.els.troopsSpin.max) || 0;
        const val = Math.trunc(avail * 0.75);
        this.els.troopsSpin.value = String(val);
        this.els.troopsSlider.value = String(val);
        this._applyEditorToGeneral();
      });

      this.els.hireBtn.addEventListener('click', () => {
        if (this.engine) this.onOpenHireModal();
      });

      this.els.retireBtn.addEventListener('click', () => {
        if (!this.engine || this.selectedGenId < 0) return;
        const doRetire = () => {
          this.engine.dismissGeneral(this.engine.playerNationId(), this.selectedGenId);
          this.refresh();
          this.onOrdersChanged();
        };
        if (this.onConfirmRetire) {
          this.onConfirmRetire('Retire General', 'Retire this general from active duty?', doRetire);
        } else {
          doRetire();
        }
      });
    }

    setEngine(engine) {
      this.engine = engine;
      this.refresh();
    }

    _orderString(g) {
      switch (g.order.type) {
        case General.GeneralOrderType.Defend: return 'Defend';
        case General.GeneralOrderType.Rest:   return 'Rest';
        case General.GeneralOrderType.Study:  return 'Study';
        case General.GeneralOrderType.Attack: {
          const nations = this.engine.nations();
          const tname =
            g.order.targetNationId >= 0 && g.order.targetNationId < nations.length
              ? nations[g.order.targetNationId].name
              : '?';
          return `Attack ${tname} (${g.order.assignedSoldiers})`;
        }
        default: return 'Defend';
      }
    }

    _esc(s) {
      return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    }

    refresh() {
      if (!this.engine) return;
      this._updating = true;

      const n = this.engine.playerNation();
      let committed = 0;
      for (let i = 0; i < n.generals.length; i++) {
        const g = n.generals[i];
        if (g.alive && g.order.type === General.GeneralOrderType.Attack) {
          committed += g.order.assignedSoldiers;
        }
      }
      const availArmy = n.soldiers + Math.max(0, n.plan.recruitSoldiers);
      this.els.header.innerHTML =
        `<strong>Active Generals:</strong> ${General.nationAliveGeneralCount(n)} &nbsp;•&nbsp; ` +
        `<strong>Available Army:</strong> ${availArmy} &nbsp;•&nbsp; ` +
        `<strong>Committed to Attack:</strong> ${committed}`;

      if (!n.generals.some((g) => g.id === this.selectedGenId)) {
        this.selectedGenId = n.generals.length > 0 ? n.generals[0].id : -1;
      }

      this.els.tbody.innerHTML = '';
      for (let i = 0; i < n.generals.length; i++) {
        const g = n.generals[i];
        const tr = document.createElement('tr');
        tr.dataset.gid = String(g.id);
        if (g.id === this.selectedGenId) tr.classList.add('selected');
        tr.innerHTML =
          `<td>${this._esc(g.name)}</td>` +
          `<td class="num">${g.age}</td>` +
          `<td class="num">${g.skill}</td>` +
          `<td class="num">${g.speed}</td>` +
          `<td class="num">${g.intelligence}</td>` +
          `<td class="num">${Math.trunc(g.morale)}%</td>` +
          `<td class="num">${g.battlesWon}W/${g.battlesLost}L</td>` +
          `<td class="ord-cell">${this._esc(this._orderString(g))}</td>`;
        tr.addEventListener('click', () => {
          this.selectedGenId = g.id;
          this.els.tbody.querySelectorAll('tr').forEach((r) => r.classList.toggle('selected', r === tr));
          this._loadSelectedGeneralIntoEditor();
        });
        this.els.tbody.appendChild(tr);
      }

      this._updating = false;
      this._loadSelectedGeneralIntoEditor();
    }

    _loadSelectedGeneralIntoEditor() {
      if (!this.engine) return;
      this._updating = true;

      const n = this.engine.playerNation();
      const sel = n.generals.find((g) => g.id === this.selectedGenId) || null;
      const hasSel = sel !== null;

      this.els.orderSelect.disabled = !hasSel;
      this.els.retireBtn.disabled = !hasSel;

      if (!sel) {
        this.els.selectedName.textContent = 'No generals available. Click "+ Hire General" to recruit one.';
        this.els.attackRow.classList.add('hidden');
        this.els.studyRow.classList.add('hidden');
        this.els.hint.textContent = '';
        this._updating = false;
        return;
      }

      this.els.selectedName.innerHTML =
        `<strong>Gen. ${this._esc(sel.name)}</strong> — Age ${sel.age}, Skill ${sel.skill}, Speed ${sel.speed}, Mind ${sel.intelligence}, Morale ${Math.trunc(sel.morale)}%`;

      this.els.orderSelect.value = String(sel.order.type);

      // Populate adjacent rival targets
      this.els.targetSelect.innerHTML = '';
      const neighbors = this.engine.map().neighborsOf(n.id);
      let matchedVal = null;
      for (let i = 0; i < neighbors.length; i++) {
        const rival = this.engine.nations()[neighbors[i]];
        if (!rival.alive) continue;
        const opt = document.createElement('option');
        opt.value = String(rival.id);
        opt.textContent = `${rival.name} (${rival.soldiers} ⚔, ${rival.land} L)`;
        this.els.targetSelect.appendChild(opt);
        if (rival.id === sel.order.targetNationId) matchedVal = opt.value;
      }
      if (matchedVal !== null) this.els.targetSelect.value = matchedVal;

      const availArmy = Math.max(0, n.soldiers + Math.max(0, n.plan.recruitSoldiers));
      this.els.troopsSpin.max = String(availArmy);
      this.els.troopsSlider.max = String(availArmy);
      const curSoldiers = sel.order.assignedSoldiers > 0 ? sel.order.assignedSoldiers : Math.trunc(availArmy * 0.6);
      const clampedSoldiers = General.clamp(curSoldiers, 0, availArmy);
      this.els.troopsSpin.value = String(clampedSoldiers);
      this.els.troopsSlider.value = String(clampedSoldiers);

      this.els.studySelect.value = String(sel.order.studyFocus);
      this._updateOrderVisibility();

      this._updating = false;
    }

    _updateOrderVisibility() {
      const type = Number(this.els.orderSelect.value);
      this.els.attackRow.classList.toggle('hidden', type !== General.GeneralOrderType.Attack);
      this.els.studyRow.classList.toggle('hidden', type !== General.GeneralOrderType.Study);

      if (!this.engine) return;
      const g = this.engine.playerNation().generals.find((u) => u.id === this.selectedGenId);
      if (!g) return;

      switch (type) {
        case General.GeneralOrderType.Defend:
          this.els.hint.textContent = 'Guards your homeland (+15% defense bonus) and restores modest morale each turn.';
          break;
        case General.GeneralOrderType.Attack:
          this.els.hint.textContent =
            this.els.targetSelect.options.length > 0
              ? 'Higher Speed captures more territory on victory and strikes first. Morale drops during warfare.'
              : 'No bordering rival nations remain.';
          break;
        case General.GeneralOrderType.Study:
          this.els.hint.textContent = `Academy tuition: $${General.GameData.generalStudyCost(g)} this turn. Higher Mind yields faster stat growth.`;
          break;
        case General.GeneralOrderType.Rest:
          this.els.hint.textContent = "Fastest morale recovery (especially for younger generals). Won't lead offensive attacks.";
          break;
      }
    }

    _applyEditorToGeneral() {
      if (!this.engine) return;
      const n = this.engine.playerNation();
      const g = n.generals.find((u) => u.id === this.selectedGenId);
      if (!g) return;

      const type = Number(this.els.orderSelect.value);
      g.order.type = type;
      if (type === General.GeneralOrderType.Attack && this.els.targetSelect.options.length > 0) {
        g.order.targetNationId = Number(this.els.targetSelect.value);
        g.order.assignedSoldiers = General.clamp(
          Math.trunc(Number(this.els.troopsSpin.value) || 0),
          0,
          Number(this.els.troopsSpin.max) || 0
        );
      } else {
        g.order.targetNationId = -1;
        g.order.assignedSoldiers = 0;
      }
      g.order.studyFocus = Number(this.els.studySelect.value);

      this._updateOrderVisibility();

      // Update order cell & header live without rebuilding table
      const tr = this.els.tbody.querySelector(`tr[data-gid="${g.id}"]`);
      if (tr) {
        const cell = tr.querySelector('.ord-cell');
        if (cell) cell.textContent = this._orderString(g);
      }
      let committed = 0;
      for (let i = 0; i < n.generals.length; i++) {
        if (n.generals[i].alive && n.generals[i].order.type === General.GeneralOrderType.Attack) {
          committed += n.generals[i].order.assignedSoldiers;
        }
      }
      const availArmy = n.soldiers + Math.max(0, n.plan.recruitSoldiers);
      this.els.header.innerHTML =
        `<strong>Active Generals:</strong> ${General.nationAliveGeneralCount(n)} &nbsp;•&nbsp; ` +
        `<strong>Available Army:</strong> ${availArmy} &nbsp;•&nbsp; ` +
        `<strong>Committed to Attack:</strong> ${committed}`;

      this.onOrdersChanged();
    }

    prepareQuickAttack(targetNationId) {
      if (!this.engine) return;
      const n = this.engine.playerNation();
      if (!this.engine.map().areNeighbors(n.id, targetNationId)) {
        this.onNotify('Not a Neighbor', 'You can only attack nations that share a border with your territory.');
        return;
      }
      if (n.generals.length === 0) {
        this.onNotify('No General', 'Hire a general first before launching an attack.');
        return;
      }

      let bestGen = n.generals[0];
      for (let i = 1; i < n.generals.length; i++) {
        if (n.generals[i].morale > bestGen.morale) bestGen = n.generals[i];
      }
      this.selectedGenId = bestGen.id;
      this.refresh();

      this._updating = true;
      this.els.orderSelect.value = String(General.GeneralOrderType.Attack);
      this.els.targetSelect.value = String(targetNationId);
      const avail = Number(this.els.troopsSpin.max) || 0;
      const commit = Math.trunc(avail * 0.65);
      this.els.troopsSpin.value = String(commit);
      this.els.troopsSlider.value = String(commit);
      this._updating = false;

      this._applyEditorToGeneral();
    }
  }

  General.GeneralsPanel = GeneralsPanel;
})(typeof globalThis !== 'undefined' ? globalThis : window);
