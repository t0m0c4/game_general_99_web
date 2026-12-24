(function (root) {
  'use strict';
  const General = (root.General = root.General || {});

  const STORAGE_THEME_KEY = 'the_general_web_theme';
  const STORAGE_QUICKSAVE_KEY = 'the_general_web_quicksave';

  class MainApp {
    constructor() {
      this.engine = new General.GameEngine();
      this.selectedNationId = this.engine.playerNationId();
      this.themeMode = this._loadSavedTheme();
      this.showArrows = true;

      this._cacheElements();
      this._initComponents();
      this._initMenus();
      this._initTabs();
      this._initSplitter();
      this._initKeyboardShortcuts();
      this._initFileLoad();

      this.applyTheme(this.themeMode);
      this.refreshAll();
    }

    _loadSavedTheme() {
      try {
        const saved = localStorage.getItem(STORAGE_THEME_KEY);
        return General.ThemeHelper.VALID_THEMES.includes(saved) ? saved : 'dark';
      } catch (_) {
        return 'dark';
      }
    }

    _cacheElements() {
      const $ = (id) => document.getElementById(id);
      this.els = {
        kpiYear: $('kpi-year'),
        kpiMoney: $('kpi-money'),
        kpiGrain: $('kpi-grain'),
        kpiLand: $('kpi-land'),
        kpiPop: $('kpi-pop'),
        kpiArmy: $('kpi-army'),
        kpiScience: $('kpi-science'),
        kpiAlive: $('kpi-alive'),
        endTurnBtn: $('btn-end-turn'),
        inspectorTitle: $('inspector-title'),
        inspectorBody: $('inspector-body'),
        quickAttackBtn: $('btn-quick-attack'),
        statusBar: $('statusbar'),
        godBadge: $('god-badge'),
        themeSelect: $('theme-select'),
        menuArrowsCheck: $('menu-arrows-check'),
        fileInput: $('load-file-input'),
        workspace: $('workspace'),
        paneLeft: $('pane-left'),
        splitter: $('main-splitter'),
      };
    }

    _initComponents() {
      this.modals = new General.Modals(
        document.getElementById('modal-backdrop'),
        document.getElementById('modal-dialog')
      );

      this.mapCanvas = new General.MapCanvas(
        document.getElementById('world-map-canvas'),
        document.getElementById('map-tooltip'),
        {
          onNationClick: (nid) => {
            this.selectedNationId = nid;
            this.updateInspector(nid);
          },
          onNationDoubleClick: (nid) => {
            if (nid !== this.engine.playerNationId()) {
              this.selectedNationId = nid;
              this.updateInspector(nid);
              this.switchTab('generals');
              this.generalsPanel.prepareQuickAttack(nid);
            }
          },
        }
      );

      this.economyPanel = new General.EconomyPanel(document.getElementById('tab-economy'), {
        onPlanChanged: () => {
          this.generalsPanel.refresh();
          this.updateKpiBar();
        },
      });

      this.generalsPanel = new General.GeneralsPanel(document.getElementById('tab-generals'), {
        onOrdersChanged: () => {
          this.economyPanel.refresh();
          this.mapCanvas.refresh();
          this.updateKpiBar();
        },
        onOpenHireModal: () => {
          this.modals.showHireGeneral(this.engine, () => {
            this.refreshAll();
            this.setStatus('General commissioned!');
          });
        },
        onConfirmRetire: (title, msg, onYes) => {
          this.modals.showConfirm(title, msg, onYes, 'Retire', 'Cancel');
        },
        onNotify: (title, msg) => {
          this.modals.showMessage(title, msg);
        },
      });

      this.sciencePanel = new General.SciencePanel(document.getElementById('tab-science'), {
        onAllocationChanged: () => {
          this.updateKpiBar();
        },
      });

      this.worldPanel = new General.WorldPanel(document.getElementById('tab-world'), {
        onNationSelected: (nid) => {
          this.selectedNationId = nid;
          this.mapCanvas.setSelectedNation(nid);
          this.updateInspector(nid);
        },
      });

      this.logPanel = new General.LogPanel(document.getElementById('tab-chronicle'));

      // Wire engine into all components
      this.mapCanvas.setEngine(this.engine);
      this.economyPanel.setEngine(this.engine);
      this.generalsPanel.setEngine(this.engine);
      this.sciencePanel.setEngine(this.engine);
      this.worldPanel.setEngine(this.engine);
      this.logPanel.setEngine(this.engine);

      // Action buttons
      this.els.endTurnBtn.addEventListener('click', () => this.onEndTurn());
      this.els.quickAttackBtn.addEventListener('click', () => {
        this.switchTab('generals');
        this.generalsPanel.prepareQuickAttack(this.selectedNationId);
      });
      this.els.themeSelect.addEventListener('change', () => {
        this.applyTheme(this.els.themeSelect.value);
        this.refreshAll();
      });
    }

    _initMenus() {
      const items = document.querySelectorAll('.menu-item');
      const closeAllMenus = () => items.forEach((m) => m.classList.remove('open'));

      items.forEach((item) => {
        const trigger = item.querySelector('.menu-trigger');
        trigger.addEventListener('click', (e) => {
          e.stopPropagation();
          const wasOpen = item.classList.contains('open');
          closeAllMenus();
          if (!wasOpen) item.classList.add('open');
        });
        trigger.addEventListener('mouseenter', () => {
          const anyOpen = Array.from(items).some((m) => m.classList.contains('open'));
          if (anyOpen) {
            closeAllMenus();
            item.classList.add('open');
          }
        });
      });

      document.addEventListener('click', closeAllMenus);

      document.querySelectorAll('[data-action]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeAllMenus();
          this._handleAction(btn.dataset.action);
        });
      });
    }

    _handleAction(action) {
      switch (action) {
        case 'new-game':      this.onNewGame(); break;
        case 'save-game':     this.onSaveGame(); break;
        case 'load-game':     this.els.fileInput.click(); break;
        case 'quick-save':    this.onQuickSave(); break;
        case 'quick-load':    this.onQuickLoad(); break;
        case 'end-turn':             this.onEndTurn(); break;
        case 'set-theme-dark':       this.applyTheme('dark'); this.refreshAll(); break;
        case 'set-theme-light':      this.applyTheme('light'); this.refreshAll(); break;
        case 'set-theme-colorblind': this.applyTheme('colorblind'); this.refreshAll(); break;
        case 'set-theme-bw':         this.applyTheme('bw'); this.refreshAll(); break;
        case 'toggle-arrows':        this.onToggleArrows(); break;
        case 'show-help':     this.modals.showHelp(); break;
        case 'show-about':    this.modals.showAbout(); break;
      }
    }

    _initTabs() {
      document.querySelectorAll('.tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => this.switchTab(btn.dataset.tab));
      });
    }

    switchTab(tabName) {
      document.querySelectorAll('.tab-btn').forEach((b) =>
        b.classList.toggle('active', b.dataset.tab === tabName)
      );
      document.querySelectorAll('.tab-pane').forEach((p) =>
        p.classList.toggle('active', p.id === `tab-${tabName}`)
      );
      if (tabName === 'world') {
        requestAnimationFrame(() => this.worldPanel.chart.render());
      }
    }

    _initSplitter() {
      let dragging = false;
      const onMove = (e) => {
        if (!dragging) return;
        const rect = this.els.workspace.getBoundingClientRect();
        const relX = e.clientX - rect.left;
        const pct = General.clamp((relX / rect.width) * 100, 30, 72);
        this.els.paneLeft.style.flex = `0 0 ${pct.toFixed(2)}%`;
      };
      const onUp = () => {
        if (!dragging) return;
        dragging = false;
        this.els.splitter.classList.remove('dragging');
        document.body.style.cursor = '';
      };

      this.els.splitter.addEventListener('mousedown', (e) => {
        e.preventDefault();
        dragging = true;
        this.els.splitter.classList.add('dragging');
        document.body.style.cursor = 'col-resize';
      });
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    }

    _initKeyboardShortcuts() {
      document.addEventListener('keydown', (e) => {
        const tag = (e.target && e.target.tagName) || '';
        const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

        // Hidden God Mode shortcut: Ctrl+Shift+G
        if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'g') {
          e.preventDefault();
          this.onOpenGodMode();
          return;
        }

        if (e.ctrlKey && !e.shiftKey && !e.altKey) {
          const k = e.key.toLowerCase();
          if (k === 's') {
            e.preventDefault();
            this.onSaveGame();
            return;
          }
          if (k === 'o') {
            e.preventDefault();
            this.els.fileInput.click();
            return;
          }
        }

        if (e.altKey && e.key.toLowerCase() === 'n') {
          e.preventDefault();
          this.onNewGame();
          return;
        }

        if (this.modals.isOpen) return;

        if (e.key === 'F9') {
          e.preventDefault();
          this.onEndTurn();
          return;
        }

        if (!typing && !e.ctrlKey && !e.altKey && !e.metaKey) {
          const tabMap = { '1': 'economy', '2': 'generals', '3': 'science', '4': 'world', '5': 'chronicle' };
          if (tabMap[e.key]) {
            this.switchTab(tabMap[e.key]);
          }
        }
      });
    }

    _initFileLoad() {
      this.els.fileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const res = General.Serialization.fromJsonString(this.engine, String(reader.result || ''));
          if (res.ok) {
            this.selectedNationId = this.engine.playerNationId();
            this.els.godBadge.classList.add('hidden');
            this.refreshAll();
            this.setStatus(`Loaded campaign from ${file.name}.`);
          } else {
            this.modals.showMessage('Load Failed', res.error);
          }
        };
        reader.readAsText(file);
        this.els.fileInput.value = '';
      });
    }

    setStatus(msg) {
      this.els.statusBar.textContent = msg;
    }

    applyTheme(mode) {
      const validMode = General.ThemeHelper.VALID_THEMES.includes(mode) ? mode : 'dark';
      this.themeMode = validMode;
      document.documentElement.setAttribute('data-theme', validMode);
      try {
        localStorage.setItem(STORAGE_THEME_KEY, validMode);
      } catch (_) {}

      if (this.els.themeSelect) {
        this.els.themeSelect.value = validMode;
      }
      document.querySelectorAll('[data-theme-check]').forEach((el) => {
        el.textContent = el.dataset.themeCheck === validMode ? '✓' : '';
      });

      this.mapCanvas.setThemeMode(validMode);
      this.worldPanel.setThemeMode(validMode);
    }

    refreshAll() {
      this.mapCanvas.setSelectedNation(this.selectedNationId);
      this.mapCanvas.refresh();
      this.economyPanel.refresh();
      this.generalsPanel.refresh();
      this.sciencePanel.refresh();
      this.worldPanel.refresh();
      this.logPanel.refresh();
      this.updateKpiBar();
      this.updateInspector(this.selectedNationId);
      this.els.endTurnBtn.disabled = this.engine.status() !== General.GameStatus.Running;
    }

    updateKpiBar() {
      const p = this.engine.playerNation();
      this.els.kpiYear.textContent = String(this.engine.currentYear());
      this.els.kpiMoney.textContent = `$${Math.trunc(p.money)}`;
      this.els.kpiGrain.textContent = `${p.grain} ($${this.engine.grainPrice().toFixed(2)})`;
      this.els.kpiLand.textContent = String(p.land);
      this.els.kpiPop.textContent = String(General.nationTotalPopulation(p));
      this.els.kpiArmy.textContent = String(p.soldiers);
      this.els.kpiScience.textContent = String(General.nationTotalScienceLevel(p));
      this.els.kpiAlive.textContent = `${this.engine.aliveNationCount()} / ${this.engine.nations().length}`;
    }

    updateInspector(nationId) {
      const nations = this.engine.nations();
      if (nationId < 0 || nationId >= nations.length) return;
      const n = nations[nationId];
      const isPlayer = n.isHuman;
      const isNeighbor = this.engine.map().areNeighbors(this.engine.playerNationId(), n.id);

      const badge = isPlayer
        ? ' (Your Nation)'
        : !n.alive
          ? ' (Eliminated)'
          : isNeighbor
            ? ' (Border Neighbor)'
            : ' (Distant Rival)';

      this.els.inspectorTitle.textContent = `${n.name}${badge}`;
      this.els.inspectorTitle.style.color = General.ThemeHelper.inspectorTitleColor(n, this.themeMode);

      if (!n.alive) {
        this.els.inspectorBody.textContent = `Conquered in ${General.kStartingYear + n.eliminatedTurn}.`;
        this.els.quickAttackBtn.classList.add('hidden');
        return;
      }

      this.els.inspectorBody.innerHTML =
        `Land: <strong>${n.land}</strong> &nbsp;•&nbsp; ` +
        `Pop: <strong>${General.nationTotalPopulation(n)}</strong> &nbsp;•&nbsp; ` +
        `Army: <strong>${n.soldiers}</strong> &nbsp;•&nbsp; ` +
        `Generals: <strong>${General.nationAliveGeneralCount(n)}</strong> &nbsp;•&nbsp; ` +
        `Science: <strong>${General.nationTotalScienceLevel(n)}</strong> &nbsp;•&nbsp; ` +
        `Score: <strong>${General.nationTotalScore(n)}</strong>`;

      const canQuickAttack = !isPlayer && isNeighbor && this.engine.status() === General.GameStatus.Running;
      this.els.quickAttackBtn.classList.toggle('hidden', !canQuickAttack);
    }

    onNewGame() {
      this.modals.showNewGame(this.engine.config(), (cfg) => {
        this.engine.newGame(cfg);
        this.selectedNationId = this.engine.playerNationId();
        this.els.godBadge.classList.add('hidden');
        document.title = 'The General — Modern HTML5 Edition';
        this.refreshAll();
        this.setStatus(
          `New campaign started! Year ${this.engine.currentYear()}, ${this.engine.nations().length} nations.`
        );
      });
    }

    onSaveGame() {
      const json = General.Serialization.toJsonString(this.engine);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = (this.engine.playerNation().name || 'campaign').replace(/[^a-z0-9_-]+/gi, '_');
      a.href = url;
      a.download = `${safeName}_${this.engine.currentYear()}.general.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.setStatus(`Saved campaign as ${a.download} (compatible with Qt 6 edition).`);
    }

    onQuickSave() {
      try {
        const json = General.Serialization.toJsonString(this.engine);
        localStorage.setItem(STORAGE_QUICKSAVE_KEY, json);
        this.setStatus(`Quick-saved Year ${this.engine.currentYear()} to browser storage.`);
      } catch (e) {
        this.modals.showMessage('Quick Save Failed', `Could not write to browser storage: ${e.message}`);
      }
    }

    onQuickLoad() {
      try {
        const json = localStorage.getItem(STORAGE_QUICKSAVE_KEY);
        if (!json) {
          this.modals.showMessage('Quick Load', 'No quick save found in browser storage yet.');
          return;
        }
        const res = General.Serialization.fromJsonString(this.engine, json);
        if (res.ok) {
          this.selectedNationId = this.engine.playerNationId();
          this.refreshAll();
          this.setStatus(`Quick-loaded Year ${this.engine.currentYear()} from browser storage.`);
        } else {
          this.modals.showMessage('Quick Load Failed', res.error);
        }
      } catch (e) {
        this.modals.showMessage('Quick Load Failed', e.message);
      }
    }

    onEndTurn() {
      if (this.engine.status() !== General.GameStatus.Running) return;

      this.engine.advanceTurn();
      this.refreshAll();

      const battles = this.engine.lastTurnBattles().length;
      this.setStatus(
        `Year ${this.engine.currentYear()} resolved — Weather ×${this.engine.lastWeatherFactor().toFixed(2)}, Grain $${this.engine.grainPrice().toFixed(2)}, ${battles} battle(s) fought.`
      );

      if (this.engine.status() === General.GameStatus.PlayerVictory) {
        const p = this.engine.playerNation();
        this.modals.showConfirm(
          'Victory!',
          `Congratulations! ${p.name} conquered the entire continent in ${this.engine.currentYear()}! Final Score: ${General.nationTotalScore(p)}. Start a new campaign?`,
          () => this.onNewGame(),
          'New Campaign',
          'Keep Viewing'
        );
      } else if (this.engine.status() === General.GameStatus.PlayerDefeat) {
        const p = this.engine.playerNation();
        this.modals.showConfirm(
          'Empire Fallen',
          `${p.name} was defeated in ${this.engine.currentYear()}. Start a new campaign?`,
          () => this.onNewGame(),
          'New Campaign',
          'Close'
        );
      }
    }

    onToggleTheme() {
      this.applyTheme(this.themeMode === 'dark' ? 'light' : 'dark');
      this.refreshAll();
    }

    onToggleArrows() {
      this.showArrows = !this.showArrows;
      this.els.menuArrowsCheck.textContent = this.showArrows ? '✓' : '';
      this.mapCanvas.setShowArrows(this.showArrows);
    }

    onOpenGodMode() {
      this.engine.setGodModeEnabled(true);
      this.els.godBadge.classList.remove('hidden');
      document.title = 'The General — Modern HTML5 Edition [GOD]';
      this.modals.showGodMode(this.engine, () => {
        this.refreshAll();
        if (this.engine.status() === General.GameStatus.PlayerVictory) {
          this.setStatus('Victory achieved!');
        }
      });
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    root.generalApp = new MainApp();
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
