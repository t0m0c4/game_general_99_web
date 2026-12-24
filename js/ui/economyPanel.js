(function (root) {
  'use strict';
  const General = (root.General = root.General || {});

  class EconomyPanel {
    constructor(container, callbacks = {}) {
      this.container = container;
      this.onPlanChanged = callbacks.onPlanChanged || (() => {});
      this.engine = null;
      this._updating = false;
      this._build();
    }

    _build() {
      this.container.innerHTML = `
        <div id="eco-warning-banner" class="banner banner-ok"></div>

        <div class="group-box">
          <div class="group-title">Grain Economy &amp; Sowing</div>
          <div class="row-between">
            <span id="eco-grain-stock"></span>
            <span id="eco-grain-price"></span>
            <span id="eco-last-harvest"></span>
          </div>

          <div class="muted">Grain Market Trade (− Sell surplus  /  + Buy grain)</div>
          <div class="row">
            <input type="range" id="eco-market-slider" class="flex-1" step="1" />
            <input type="number" id="eco-market-spin" step="10" />
            <button type="button" id="eco-sell-surplus" class="btn btn-sm">Sell Surplus</button>
            <button type="button" id="eco-reset-trade" class="btn btn-sm" style="min-width:34px;">0</button>
          </div>
          <div id="eco-market-cash" class="muted"></div>

          <div class="muted" style="margin-top:4px;">Grain to Sow (harvests next year at ×2+ yield)</div>
          <div class="row">
            <input type="range" id="eco-sow-slider" class="flex-1" step="1" />
            <input type="number" id="eco-sow-spin" step="10" />
            <button type="button" id="eco-safe-sow" class="btn btn-sm">Safe Max</button>
          </div>
          <div id="eco-sow-hint" class="muted"></div>
        </div>

        <div class="group-box">
          <div class="group-title">Population, Taxes &amp; Recruitment</div>
          <div id="eco-pop-breakdown"></div>

          <div class="pop-grid">
            <label for="eco-tax-slider">Tax Rate:</label>
            <input type="range" id="eco-tax-slider" min="5" max="35" step="1" style="width:100%;" />
            <span id="eco-tax-lbl" style="min-width:44px;text-align:right;font-weight:700;">15%</span>

            <label for="eco-soldier-spin">Recruit / Disband Soldiers ($100):</label>
            <input type="number" id="eco-soldier-spin" step="10" />
            <div class="row">
              <button type="button" id="eco-sol-p50" class="btn btn-sm">+50</button>
              <button type="button" id="eco-sol-m50" class="btn btn-sm">-50</button>
            </div>

            <label for="eco-scientist-spin">Recruit / Dismiss Scientists ($120):</label>
            <input type="number" id="eco-scientist-spin" step="5" />
            <div class="row">
              <button type="button" id="eco-sci-p20" class="btn btn-sm">+20</button>
              <button type="button" id="eco-sci-m20" class="btn btn-sm">-20</button>
            </div>
          </div>
        </div>

        <div class="group-box">
          <div class="group-title">End-of-Year Budget &amp; Harvest Forecast</div>
          <div class="forecast-grid">
            <span class="fc-label">Next Year Harvest:</span>
            <span class="fc-val" id="fc-harvest">-</span>
            <span class="fc-label">Food Needed / Balance:</span>
            <span class="fc-val" id="fc-feed">-</span>

            <span class="fc-label">Tax Revenue:</span>
            <span class="fc-val" id="fc-tax">-</span>
            <span class="fc-label">Army &amp; Science Upkeep:</span>
            <span class="fc-val" id="fc-upkeep">-</span>

            <span class="fc-label">General Tuition:</span>
            <span class="fc-val" id="fc-study">-</span>
            <span class="fc-label">Projected Population Δ:</span>
            <span class="fc-val" id="fc-growth">-</span>

            <span class="fc-label">Projected Treasury:</span>
            <span class="fc-val fc-span" id="fc-money">-</span>
          </div>
        </div>
      `;

      const $ = (id) => this.container.querySelector('#' + id);
      this.els = {
        banner: $('eco-warning-banner'),
        grainStock: $('eco-grain-stock'),
        grainPrice: $('eco-grain-price'),
        lastHarvest: $('eco-last-harvest'),
        marketSlider: $('eco-market-slider'),
        marketSpin: $('eco-market-spin'),
        marketCash: $('eco-market-cash'),
        sowSlider: $('eco-sow-slider'),
        sowSpin: $('eco-sow-spin'),
        sowHint: $('eco-sow-hint'),
        popBreakdown: $('eco-pop-breakdown'),
        taxSlider: $('eco-tax-slider'),
        taxLbl: $('eco-tax-lbl'),
        soldierSpin: $('eco-soldier-spin'),
        scientistSpin: $('eco-scientist-spin'),
        fcHarvest: $('fc-harvest'),
        fcFeed: $('fc-feed'),
        fcTax: $('fc-tax'),
        fcUpkeep: $('fc-upkeep'),
        fcStudy: $('fc-study'),
        fcGrowth: $('fc-growth'),
        fcMoney: $('fc-money'),
      };

      const bindSliderPair = (slider, spin, onUpdate) => {
        slider.addEventListener('input', () => {
          if (this._updating) return;
          this._updating = true;
          spin.value = slider.value;
          this._updating = false;
          onUpdate();
        });
        spin.addEventListener('input', () => {
          if (this._updating) return;
          const v = Number(spin.value);
          if (Number.isNaN(v)) return;
          const clamped = General.clamp(Math.trunc(v), Number(spin.min), Number(spin.max));
          this._updating = true;
          slider.value = String(clamped);
          this._updating = false;
          onUpdate();
        });
      };

      bindSliderPair(this.els.marketSlider, this.els.marketSpin, () => this._syncFromInputs(true));
      bindSliderPair(this.els.sowSlider, this.els.sowSpin, () => this._syncFromInputs(false));

      this.els.taxSlider.addEventListener('input', () => {
        if (!this._updating) this._syncFromInputs(false);
      });
      this.els.soldierSpin.addEventListener('input', () => {
        if (!this._updating) this._syncFromInputs(false);
      });
      this.els.scientistSpin.addEventListener('input', () => {
        if (!this._updating) this._syncFromInputs(false);
      });

      $('eco-sell-surplus').addEventListener('click', () => {
        if (!this.engine) return;
        const n = this.engine.playerNation();
        const need = General.Economy.grainNeededToFeed(n);
        const safeKeep = n.plan.grainToSow + Math.ceil(need * 1.05);
        const surplus = Math.max(0, n.grain - safeKeep);
        n.plan.grainDeltaMarket = -surplus;
        this.refresh();
        this.onPlanChanged();
      });

      $('eco-reset-trade').addEventListener('click', () => {
        if (!this.engine) return;
        this.engine.playerNation().plan.grainDeltaMarket = 0;
        this.refresh();
        this.onPlanChanged();
      });

      $('eco-safe-sow').addEventListener('click', () => {
        if (!this.engine) return;
        const n = this.engine.playerNation();
        const need = General.Economy.grainNeededToFeed(n);
        const avail = Math.max(0, n.grain + n.plan.grainDeltaMarket - need);
        n.plan.grainToSow = Math.min(avail, General.Economy.maxSowableGrain(n));
        this.refresh();
        this.onPlanChanged();
      });

      const adjustSpin = (spinEl, delta) => {
        const cur = Number(spinEl.value) || 0;
        const next = General.clamp(cur + delta, Number(spinEl.min), Number(spinEl.max));
        spinEl.value = String(next);
        this._syncFromInputs(false);
      };
      $('eco-sol-p50').addEventListener('click', () => adjustSpin(this.els.soldierSpin, 50));
      $('eco-sol-m50').addEventListener('click', () => adjustSpin(this.els.soldierSpin, -50));
      $('eco-sci-p20').addEventListener('click', () => adjustSpin(this.els.scientistSpin, 20));
      $('eco-sci-m20').addEventListener('click', () => adjustSpin(this.els.scientistSpin, -20));
    }

    setEngine(engine) {
      this.engine = engine;
      this.refresh();
    }

    _syncFromInputs(marketChanged) {
      if (!this.engine) return;
      const n = this.engine.playerNation();
      const price = this.engine.grainPrice();
      const maxBuy = Math.max(0, Math.floor(Math.max(0, n.money) / Math.max(1, price)));
      const maxSow = General.Economy.maxSowableGrain(n);
      const maxRecruit = Math.max(0, n.citizens - 50);

      n.plan.grainDeltaMarket = General.clamp(Math.trunc(Number(this.els.marketSpin.value) || 0), -n.grain, maxBuy);

      const availForSow = Math.max(0, n.grain + n.plan.grainDeltaMarket);
      const sowUpper = Math.min(maxSow, availForSow);
      if (marketChanged) {
        this._updating = true;
        this.els.sowSlider.max = String(sowUpper);
        this.els.sowSpin.max = String(sowUpper);
        if (Number(this.els.sowSpin.value) > sowUpper) {
          this.els.sowSpin.value = String(sowUpper);
          this.els.sowSlider.value = String(sowUpper);
        }
        this._updating = false;
      }

      n.plan.grainToSow = General.clamp(Math.trunc(Number(this.els.sowSpin.value) || 0), 0, sowUpper);
      n.plan.taxRate = General.clamp(Number(this.els.taxSlider.value) || 15, 5, 35) / 100.0;
      n.plan.recruitSoldiers = General.clamp(Math.trunc(Number(this.els.soldierSpin.value) || 0), -n.soldiers, maxRecruit);
      n.plan.recruitScientists = General.clamp(Math.trunc(Number(this.els.scientistSpin.value) || 0), -n.scientists, maxRecruit);

      this.updateForecastLabels();
      this.onPlanChanged();
    }

    refresh() {
      if (!this.engine) return;
      this._updating = true;

      const n = this.engine.playerNation();
      const price = this.engine.grainPrice();
      const maxBuy = Math.max(0, Math.floor(Math.max(0, n.money) / Math.max(1, price)));
      const maxSow = General.Economy.maxSowableGrain(n);

      this.els.grainStock.innerHTML = `<strong>Grain Stock:</strong> ${n.grain}`;
      this.els.grainPrice.innerHTML = `<strong>Market Price:</strong> $${price.toFixed(2)} / unit`;
      this.els.lastHarvest.innerHTML = `<strong>Last Harvest:</strong> ${Math.trunc(n.lastHarvest)}`;

      const marketVal = General.clamp(n.plan.grainDeltaMarket, -n.grain, maxBuy);
      this.els.marketSlider.min = String(-n.grain);
      this.els.marketSlider.max = String(maxBuy);
      this.els.marketSpin.min = String(-n.grain);
      this.els.marketSpin.max = String(maxBuy);
      this.els.marketSlider.value = String(marketVal);
      this.els.marketSpin.value = String(marketVal);

      const availForSow = Math.max(0, n.grain + marketVal);
      const sowUpper = Math.min(maxSow, availForSow);
      const sowVal = General.clamp(n.plan.grainToSow, 0, sowUpper);
      this.els.sowSlider.min = '0';
      this.els.sowSlider.max = String(sowUpper);
      this.els.sowSpin.min = '0';
      this.els.sowSpin.max = String(sowUpper);
      this.els.sowSlider.value = String(sowVal);
      this.els.sowSpin.value = String(sowVal);

      this.els.taxSlider.value = String(Math.round(n.plan.taxRate * 100));

      const maxRecruit = Math.max(0, n.citizens - 50);
      this.els.soldierSpin.min = String(-n.soldiers);
      this.els.soldierSpin.max = String(maxRecruit);
      this.els.soldierSpin.value = String(General.clamp(n.plan.recruitSoldiers, -n.soldiers, maxRecruit));

      this.els.scientistSpin.min = String(-n.scientists);
      this.els.scientistSpin.max = String(maxRecruit);
      this.els.scientistSpin.value = String(General.clamp(n.plan.recruitScientists, -n.scientists, maxRecruit));

      this._updating = false;
      this.updateForecastLabels();
    }

    updateForecastLabels() {
      if (!this.engine) return;
      const n = this.engine.playerNation();
      const price = this.engine.grainPrice();
      const f = General.Economy.computeForecast(n, price);

      this.els.taxLbl.textContent = `${Math.round(n.plan.taxRate * 100)}%`;

      const trade = n.plan.grainDeltaMarket;
      if (trade === 0) {
        this.els.marketCash.textContent = 'No market trade scheduled.';
      } else if (trade < 0) {
        this.els.marketCash.innerHTML = `Selling ${-trade} grain → <strong>+$${Math.round(-trade * price)}</strong>`;
      } else {
        this.els.marketCash.innerHTML = `Buying ${trade} grain → <strong>-$${Math.round(trade * price)}</strong>`;
      }

      this.els.sowHint.textContent = `Max sowable capacity: ${f.maxSowable} (limited by land & peasants) • Yield multiplier: ×${General.Economy.harvestYieldMultiplier(n, 1.0).toFixed(2)}`;

      this.els.popBreakdown.innerHTML =
        `<strong>Citizens:</strong> ${n.citizens} &nbsp;•&nbsp; ` +
        `<strong>Scientists:</strong> ${n.scientists} &nbsp;•&nbsp; ` +
        `<strong>Soldiers:</strong> ${n.soldiers} &nbsp;•&nbsp; ` +
        `<strong>Capacity:</strong> ${General.nationTotalPopulation(n)} / ${f.populationCap}`;

      this.els.fcHarvest.textContent = `~${Math.round(f.expectedHarvest)} grain`;
      this.els.fcFeed.textContent = `${f.grainNeededToFeed} / ${f.expectedGrainSurplus >= 0 ? '+' : ''}${f.expectedGrainSurplus} surplus`;
      this.els.fcTax.textContent = `+$${Math.round(f.expectedTaxIncome)}`;
      this.els.fcUpkeep.textContent = `-$${Math.round(f.expectedUpkeep)}`;
      this.els.fcStudy.textContent = `-$${Math.round(f.expectedStudyCost)}`;
      this.els.fcGrowth.textContent = `${f.projectedGrowth >= 0 ? '+' : ''}${f.projectedGrowth}`;
      this.els.fcMoney.innerHTML =
        `<strong>$${Math.round(f.projectedMoney)}</strong> (recruitment: ${f.expectedRecruitCost >= 0 ? '-' : '+'}$${Math.round(Math.abs(f.expectedRecruitCost))})`;

      if (f.famineWarning && f.bankruptcyWarning) {
        this.els.banner.className = 'banner banner-warn';
        this.els.banner.textContent = `⚠ FAMINE & DEFICIT WARNING: Short ${-f.expectedGrainSurplus} grain and projected treasury is $${Math.trunc(f.projectedMoney)}!`;
      } else if (f.famineWarning) {
        this.els.banner.className = 'banner banner-warn';
        this.els.banner.textContent = `⚠ FAMINE WARNING: Reduce sowing or buy at least ${-f.expectedGrainSurplus} grain to feed your people.`;
      } else if (f.bankruptcyWarning) {
        this.els.banner.className = 'banner banner-warn';
        this.els.banner.textContent = `⚠ DEFICIT WARNING: Projected treasury is $${Math.trunc(f.projectedMoney)}. Sell surplus grain or reduce upkeep.`;
      } else {
        this.els.banner.className = 'banner banner-ok';
        this.els.banner.textContent = `✓ Economy looks healthy: +${f.expectedGrainSurplus} grain reserve and $${Math.trunc(f.projectedMoney)} projected treasury.`;
      }
    }
  }

  General.EconomyPanel = EconomyPanel;
})(typeof globalThis !== 'undefined' ? globalThis : window);
