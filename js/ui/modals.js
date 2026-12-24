(function (root) {
  'use strict';
  const General = (root.General = root.General || {});

  class Modals {
    constructor(backdropEl, dialogEl) {
      this.backdrop = backdropEl;
      this.dialog = dialogEl;
      this.isOpen = false;

      this.backdrop.addEventListener('click', (e) => {
        if (e.target === this.backdrop) this.close();
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.isOpen) {
          this.close();
        }
      });
    }

    _esc(s) {
      return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    }

    open(title, bodyHtml, footerHtml) {
      this.dialog.innerHTML = `
        <div class="modal-header">
          <div class="modal-title">${this._esc(title)}</div>
          <button type="button" class="modal-close" aria-label="Close">×</button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
        <div class="modal-footer">${footerHtml}</div>
      `;
      this.dialog.querySelector('.modal-close').addEventListener('click', () => this.close());
      this.backdrop.classList.remove('hidden');
      this.isOpen = true;
    }

    close() {
      this.backdrop.classList.add('hidden');
      this.dialog.innerHTML = '';
      this.isOpen = false;
    }

    showMessage(title, messageHtml) {
      this.open(title, `<div>${messageHtml}</div>`, `<button type="button" class="btn btn-primary" id="mdl-ok">OK</button>`);
      this.dialog.querySelector('#mdl-ok').addEventListener('click', () => this.close());
    }

    showConfirm(title, message, onYes, yesLabel = 'Yes', noLabel = 'Cancel') {
      this.open(
        title,
        `<div>${this._esc(message)}</div>`,
        `<button type="button" class="btn" id="mdl-no">${this._esc(noLabel)}</button>
         <button type="button" class="btn btn-primary" id="mdl-yes">${this._esc(yesLabel)}</button>`
      );
      this.dialog.querySelector('#mdl-no').addEventListener('click', () => this.close());
      this.dialog.querySelector('#mdl-yes').addEventListener('click', () => {
        this.close();
        onYes();
      });
    }

    showNewGame(currentCfg, onStart) {
      const presets = General.GameData.countryColors().slice(0, 10);
      let selectedColor = currentCfg.playerColor || '#2ea0dc';

      const swatchHtml = presets
        .map(
          (c) =>
            `<button type="button" class="color-swatch-btn ${c.toLowerCase() === selectedColor.toLowerCase() ? 'active' : ''}" data-color="${c}" style="background:${c};" title="${c}"></button>`
        )
        .join('');

      const mapSizeIdx = currentCfg.mapWidth === 36 ? 0 : currentCfg.mapWidth === 56 ? 2 : 1;

      this.open(
        'New Campaign — The General',
        `
          <div class="form-grid">
            <label for="ng-name">Your Nation Name:</label>
            <input type="text" id="ng-name" value="${this._esc(currentCfg.playerNationName || 'Republic')}" maxlength="28" />

            <label for="ng-color">Banner Color:</label>
            <div class="color-picker-row">
              <input type="color" id="ng-color" value="${selectedColor}" style="width:42px;height:28px;padding:0;border:none;background:none;cursor:pointer;" />
              ${swatchHtml}
            </div>

            <label for="ng-count">Number of Nations (2–20):</label>
            <input type="number" id="ng-count" min="2" max="20" value="${currentCfg.nationCount || 8}" />

            <label for="ng-diff">AI Difficulty:</label>
            <select id="ng-diff">
              <option value="0" ${currentCfg.difficulty === 0 ? 'selected' : ''}>Normal (Forgiving AI)</option>
              <option value="1" ${currentCfg.difficulty === 1 ? 'selected' : ''}>Classic Tough (Fair Strong AI)</option>
              <option value="2" ${currentCfg.difficulty === 2 ? 'selected' : ''}>Grandmaster (Aggressive AI)</option>
            </select>

            <label for="ng-size">Map Size:</label>
            <select id="ng-size">
              <option value="0" ${mapSizeIdx === 0 ? 'selected' : ''}>Compact (36 × 22)</option>
              <option value="1" ${mapSizeIdx === 1 ? 'selected' : ''}>Standard (44 × 28)</option>
              <option value="2" ${mapSizeIdx === 2 ? 'selected' : ''}>Large (56 × 34)</option>
            </select>

            <label for="ng-seed">Map Seed (0 = Random):</label>
            <input type="number" id="ng-seed" min="0" max="999999999" value="0" />
          </div>
          <div class="muted">
            All nations begin with equal territory, population, grain, treasury, and one general — true to classic <i>The General</i>.
          </div>
        `,
        `
          <button type="button" class="btn" id="ng-cancel">Cancel</button>
          <button type="button" class="btn btn-primary" id="ng-start">Start Campaign</button>
        `
      );

      const colorInput = this.dialog.querySelector('#ng-color');
      const swatches = this.dialog.querySelectorAll('.color-swatch-btn');
      const syncSwatches = () => {
        swatches.forEach((b) =>
          b.classList.toggle('active', b.dataset.color.toLowerCase() === selectedColor.toLowerCase())
        );
      };
      colorInput.addEventListener('input', () => {
        selectedColor = colorInput.value;
        syncSwatches();
      });
      swatches.forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedColor = btn.dataset.color;
          colorInput.value = selectedColor;
          syncSwatches();
        });
      });

      this.dialog.querySelector('#ng-cancel').addEventListener('click', () => this.close());
      this.dialog.querySelector('#ng-start').addEventListener('click', () => {
        const name = this.dialog.querySelector('#ng-name').value.trim() || 'Republic';
        const nationCount = General.clamp(Number(this.dialog.querySelector('#ng-count').value) || 8, 2, 20);
        const difficulty = Number(this.dialog.querySelector('#ng-diff').value);
        const sizeVal = Number(this.dialog.querySelector('#ng-size').value);
        const seed = Math.max(0, Math.trunc(Number(this.dialog.querySelector('#ng-seed').value) || 0));

        let mapWidth = 44;
        let mapHeight = 28;
        if (sizeVal === 0) { mapWidth = 36; mapHeight = 22; }
        else if (sizeVal === 2) { mapWidth = 56; mapHeight = 34; }

        this.close();
        onStart(
          General.createGameConfig({
            playerNationName: name,
            playerColor: selectedColor,
            nationCount,
            difficulty,
            mapWidth,
            mapHeight,
            seed,
          })
        );
      });
    }

    showHireGeneral(engine, onHired) {
      const player = engine.playerNation();
      const market = player.hireMarket;
      let selectedMarketIdx = market.length > 0 ? 0 : -1;

      const marketRows =
        market.length > 0
          ? market
              .map((g, i) => {
                const cost = General.GameData.generalHireCost(g);
                return `
                  <tr data-idx="${i}" class="${i === 0 ? 'selected' : ''}">
                    <td>${this._esc(g.name)}</td>
                    <td class="num">${g.age}</td>
                    <td class="num">${g.skill}</td>
                    <td class="num">${g.speed}</td>
                    <td class="num">${g.intelligence}</td>
                    <td class="num">$${cost}</td>
                  </tr>
                `;
              })
              .join('')
          : `<tr><td colspan="6" class="muted" style="text-align:center;padding:14px;">Academy pool is empty this year.</td></tr>`;

      this.open(
        'Recruit General',
        `
          <div><strong>Available Treasury:</strong> $${Math.trunc(player.money)}</div>
          <div id="hire-error" class="banner banner-warn hidden"></div>

          <div class="modal-tabs">
            <button type="button" class="modal-tab-btn active" data-htab="pool">Academy Pool</button>
            <button type="button" class="modal-tab-btn" data-htab="custom">Custom Commission</button>
          </div>

          <div id="hire-pane-pool" style="display:flex;flex-direction:column;gap:10px;">
            <div class="table-wrap" style="max-height:210px;">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Candidate</th>
                    <th class="num">Age</th>
                    <th class="num">Skill</th>
                    <th class="num">Speed</th>
                    <th class="num">Mind</th>
                    <th class="num">Cost ($)</th>
                  </tr>
                </thead>
                <tbody id="hire-pool-tbody">${marketRows}</tbody>
              </table>
            </div>
            <button type="button" id="hire-btn-pool" class="btn btn-primary" ${market.length === 0 ? 'disabled' : ''}>
              Hire Selected Candidate
            </button>
          </div>

          <div id="hire-pane-custom" class="hidden" style="display:flex;flex-direction:column;gap:10px;">
            <div class="form-grid">
              <label for="hc-name">Name:</label>
              <input type="text" id="hc-name" placeholder="Leave blank for random name" />

              <label for="hc-age">Age (18–65, younger lasts longer):</label>
              <input type="number" id="hc-age" min="18" max="65" value="24" />

              <label for="hc-skill">Combat Skill (10–90):</label>
              <input type="number" id="hc-skill" min="10" max="90" value="45" />

              <label for="hc-speed">Speed (10–90, land seized &amp; initiative):</label>
              <input type="number" id="hc-speed" min="10" max="90" value="45" />

              <label for="hc-mind">Intelligence (10–90, study &amp; XP):</label>
              <input type="number" id="hc-mind" min="10" max="90" value="45" />
            </div>
            <div id="hc-cost"></div>
            <button type="button" id="hire-btn-custom" class="btn btn-primary">Commission Custom General</button>
          </div>
        `,
        `<button type="button" class="btn" id="hire-close">Close</button>`
      );

      const errEl = this.dialog.querySelector('#hire-error');
      const showErr = (msg) => {
        errEl.textContent = msg;
        errEl.classList.remove('hidden');
      };

      const poolPane = this.dialog.querySelector('#hire-pane-pool');
      const custPane = this.dialog.querySelector('#hire-pane-custom');
      this.dialog.querySelectorAll('.modal-tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.dialog.querySelectorAll('.modal-tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
          const isPool = btn.dataset.htab === 'pool';
          poolPane.classList.toggle('hidden', !isPool);
          custPane.classList.toggle('hidden', isPool);
          errEl.classList.add('hidden');
        });
      });

      this.dialog.querySelectorAll('#hire-pool-tbody tr[data-idx]').forEach((tr) => {
        tr.addEventListener('click', () => {
          selectedMarketIdx = Number(tr.dataset.idx);
          this.dialog.querySelectorAll('#hire-pool-tbody tr').forEach((r) => r.classList.toggle('selected', r === tr));
        });
      });

      this.dialog.querySelector('#hire-btn-pool').addEventListener('click', () => {
        if (selectedMarketIdx < 0) return;
        const res = engine.hireGeneralFromMarket(engine.playerNationId(), selectedMarketIdx);
        if (res.ok) {
          this.close();
          onHired();
        } else {
          showErr(res.error);
        }
      });

      const ageIn = this.dialog.querySelector('#hc-age');
      const skillIn = this.dialog.querySelector('#hc-skill');
      const speedIn = this.dialog.querySelector('#hc-speed');
      const mindIn = this.dialog.querySelector('#hc-mind');
      const costEl = this.dialog.querySelector('#hc-cost');

      const updateCost = () => {
        const spec = {
          age: General.clamp(Number(ageIn.value) || 24, 18, 65),
          skill: General.clamp(Number(skillIn.value) || 45, 10, 90),
          speed: General.clamp(Number(speedIn.value) || 45, 10, 90),
          intelligence: General.clamp(Number(mindIn.value) || 45, 10, 90),
        };
        const cost = General.GameData.generalHireCost(spec);
        costEl.innerHTML = `<strong>Commission Cost:</strong> $${cost}`;
      };
      [ageIn, skillIn, speedIn, mindIn].forEach((el) => el.addEventListener('input', updateCost));
      updateCost();

      this.dialog.querySelector('#hire-btn-custom').addEventListener('click', () => {
        const spec = {
          name: this.dialog.querySelector('#hc-name').value.trim(),
          age: Number(ageIn.value) || 24,
          skill: Number(skillIn.value) || 45,
          speed: Number(speedIn.value) || 45,
          intelligence: Number(mindIn.value) || 45,
        };
        const res = engine.hireCustomGeneral(engine.playerNationId(), spec);
        if (res.ok) {
          this.close();
          onHired();
        } else {
          showErr(res.error);
        }
      });

      this.dialog.querySelector('#hire-close').addEventListener('click', () => this.close());
    }

    showGodMode(engine, onStateChanged) {
      this.open(
        'Command Console',
        `
          <div class="banner banner-warn"><strong>Hidden God Mode Active</strong> — changes apply immediately.</div>

          <label class="row" style="cursor:pointer;">
            <input type="checkbox" id="god-invincible" ${engine.playerNation().godInvincible ? 'checked' : ''} />
            <span>Invincibility (0 casualties, no famine, no desertion, always win battles)</span>
          </label>

          <div class="group-box">
            <div class="group-title">Treasury, Grain &amp; Forces</div>
            <div class="god-grid">
              <button type="button" class="btn" id="god-cash">+$50,000 Treasury</button>
              <button type="button" class="btn" id="god-grain">+5,000 Grain</button>
              <button type="button" class="btn" id="god-sol">+1,000 Soldiers</button>
              <button type="button" class="btn" id="god-sci">+200 Scientists</button>
              <button type="button" class="btn" id="god-cit">+1,000 Citizens</button>
              <button type="button" class="btn" id="god-boost">+3 Levels All Science</button>
            </div>
          </div>

          <div class="group-box">
            <div class="group-title">Generals</div>
            <div class="god-grid">
              <button type="button" class="btn" id="god-legend">Spawn Legend General (99/99/99)</button>
              <button type="button" class="btn" id="god-morale">Restore All Morale 100%</button>
            </div>
          </div>

          <div class="group-box">
            <div class="group-title">World Control</div>
            <div class="row">
              <select id="god-target" class="flex-1"></select>
              <button type="button" class="btn" id="god-weaken">Weaken Rival</button>
              <button type="button" class="btn btn-danger" id="god-annex">Annex Rival</button>
            </div>
            <button type="button" class="btn btn-primary" id="god-win">Annex All Rivals (Instant Victory)</button>
          </div>
        `,
        `<button type="button" class="btn" id="god-close">Close</button>`
      );

      const targetSelect = this.dialog.querySelector('#god-target');
      const populateTargets = () => {
        targetSelect.innerHTML = '';
        const pid = engine.playerNationId();
        for (const n of engine.nations()) {
          if (n.id !== pid && n.alive) {
            const opt = document.createElement('option');
            opt.value = String(n.id);
            opt.textContent = `${n.name} (${n.land} L, ${n.soldiers} ⚔)`;
            targetSelect.appendChild(opt);
          }
        }
      };
      populateTargets();

      this.dialog.querySelector('#god-invincible').addEventListener('change', (e) => {
        engine.godSetInvincible(e.target.checked);
        onStateChanged();
      });
      this.dialog.querySelector('#god-cash').addEventListener('click', () => { engine.godAddResources(50000, 0, 0, 0, 0); onStateChanged(); });
      this.dialog.querySelector('#god-grain').addEventListener('click', () => { engine.godAddResources(0, 5000, 0, 0, 0); onStateChanged(); });
      this.dialog.querySelector('#god-sol').addEventListener('click', () => { engine.godAddResources(0, 0, 0, 1000, 0); onStateChanged(); });
      this.dialog.querySelector('#god-sci').addEventListener('click', () => { engine.godAddResources(0, 0, 0, 0, 200); onStateChanged(); });
      this.dialog.querySelector('#god-cit').addEventListener('click', () => { engine.godAddResources(0, 0, 1000, 0, 0); onStateChanged(); });
      this.dialog.querySelector('#god-boost').addEventListener('click', () => { engine.godBoostScience(3); onStateChanged(); });
      this.dialog.querySelector('#god-legend').addEventListener('click', () => { engine.godSpawnLegendGeneral(); onStateChanged(); });
      this.dialog.querySelector('#god-morale').addEventListener('click', () => { engine.godRestoreMorale(); onStateChanged(); });
      this.dialog.querySelector('#god-weaken').addEventListener('click', () => {
        if (!targetSelect.options.length) return;
        engine.godWeakenNation(Number(targetSelect.value));
        populateTargets();
        onStateChanged();
      });
      this.dialog.querySelector('#god-annex').addEventListener('click', () => {
        if (!targetSelect.options.length) return;
        engine.godAnnexNation(Number(targetSelect.value));
        populateTargets();
        onStateChanged();
      });
      this.dialog.querySelector('#god-win').addEventListener('click', () => {
        engine.godAnnexAllRivals();
        populateTargets();
        onStateChanged();
      });
      this.dialog.querySelector('#god-close').addEventListener('click', () => this.close());
    }

    showHelp() {
      this.open(
        'How to Play — The General',
        `
          <h4 style="margin:0;">Core Gameplay Loop</h4>
          <ol class="help-list">
            <li><strong>Grain Economy:</strong> Each turn you <em>sow</em> grain (limited by land &amp; peasants). Next year it harvests at <strong>×2+</strong> yield. Keep enough to feed your people or famine strikes! Sell surplus on the market for cash.</li>
            <li><strong>Population:</strong> Convert Citizens into <strong>Soldiers</strong> ($100) for war or <strong>Scientists</strong> ($120) for research. Balance tax rates and upkeep.</li>
            <li><strong>Science (6 Tracks):</strong> Allocate 100% of research across Population Density, Natural Growth, Agriculture, Finance, Army Health, and Scientific Level.</li>
            <li><strong>Generals:</strong> Hire from the Academy or commission custom generals. Assign them to <strong>Attack</strong> bordering neighbors, <strong>Defend</strong>, <strong>Study</strong>, or <strong>Rest</strong>. Higher <em>Speed</em> seizes more territory on victory!</li>
            <li><strong>Simultaneous Turns:</strong> Press <strong>End Turn (F9)</strong>. All nations resolve harvest, economy, research, and battles simultaneously.</li>
          </ol>
          <div class="muted">
            <em>Tip: Double-click any bordering rival nation on the map to quickly prepare an attack order! Press keys 1–5 to switch tabs.</em>
          </div>
        `,
        `<button type="button" class="btn btn-primary" id="help-ok">Got It</button>`
      );
      this.dialog.querySelector('#help-ok').addEventListener('click', () => this.close());
    }

    showAbout() {
      this.open(
        'About The General',
        `
          <h4 style="margin:0;">The General — Modern HTML5 Edition</h4>
          <p style="margin:0;">A faithful HTML5 Canvas &amp; JavaScript port of the Qt 6 C++20 remake inspired by <strong>The General</strong> (<em>«Генерал»</em>, 1999) by NewGame Software / Dmitry Gusarov.</p>
          <p class="muted" style="margin:0;">Campaign <code>.json</code> save files are 100% cross-compatible with the Qt 6 desktop edition.</p>
        `,
        `<button type="button" class="btn btn-primary" id="about-ok">Close</button>`
      );
      this.dialog.querySelector('#about-ok').addEventListener('click', () => this.close());
    }
  }

  General.Modals = Modals;
})(typeof globalThis !== 'undefined' ? globalThis : window);
