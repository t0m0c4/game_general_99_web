(function (root) {
  'use strict';
  const General = (root.General = root.General || {});

  class GameEngine {
    constructor(config = null) {
      this._config = General.createGameConfig();
      this._seed = 0;
      this._rng = new General.Rng(1);
      this._turn = 1;
      this._grainPrice = 8.50;
      this._lastWeather = 1.0;
      this._status = General.GameStatus.Running;
      this._playerNationId = 0;
      this._nextGeneralId = 1;
      this._godModeEnabled = false;
      this._map = new General.WorldMap();
      this._nations = [];
      this._histories = [];
      this._grainPriceHistory = [];
      this._logs = [];
      this._lastTurnBattles = [];

      this.newGame(config || General.createGameConfig());
    }

    newGame(configInput) {
      const cfg = General.createGameConfig(configInput || {});
      cfg.nationCount = General.clamp(cfg.nationCount, General.kMinNations, General.kMaxNations);
      this._config = cfg;
      this._seed =
        cfg.seed && cfg.seed !== 0
          ? (cfg.seed >>> 0)
          : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
      this._rng.seed(this._seed);

      this._turn = 1;
      this._grainPrice = 8.50;
      this._lastWeather = 1.0;
      this._status = General.GameStatus.Running;
      this._playerNationId = 0;
      this._nextGeneralId = 1;
      this._godModeEnabled = false;
      this._logs = [];
      this._lastTurnBattles = [];
      this._grainPriceHistory = [];

      this._map = new General.WorldMap();
      this._map.generate(cfg.mapWidth, cfg.mapHeight, cfg.nationCount, this._rng);
      const landCounts = this._map.nationLandCounts(cfg.nationCount);

      const names = General.GameData.countryNames();
      const colors = General.GameData.countryColors();

      const playerNameLower = (cfg.playerNationName || 'Republic').trim().toLowerCase();
      const aiNames = names.filter((nm) => nm.toLowerCase() !== playerNameLower);
      this._rng.shuffle(aiNames);

      const pRgb = General.hexToRgb(cfg.playerColor);
      const aiColors = colors.filter((c) => {
        const rgb = General.hexToRgb(c);
        const dist = Math.abs(rgb.r - pRgb.r) + Math.abs(rgb.g - pRgb.g) + Math.abs(rgb.b - pRgb.b);
        return dist > 60;
      });

      this._nations = [];
      this._histories = Array.from({ length: cfg.nationCount }, () => []);

      for (let i = 0; i < cfg.nationCount; i++) {
        const isHuman = i === this._playerNationId;
        let name = isHuman
          ? (cfg.playerNationName || '').trim()
          : i - 1 < aiNames.length
            ? aiNames[i - 1]
            : `Nation ${i + 1}`;
        if (!name) name = 'Republic';

        const color = isHuman
          ? cfg.playerColor
          : i - 1 < aiColors.length
            ? aiColors[i - 1]
            : colors[i % colors.length];

        const n = General.createNation({
          id: i,
          isHuman,
          name,
          color,
          personality: isHuman ? General.AiPersonality.Balanced : this._rng.int(0, 4),
          alive: true,
          land: landCounts[i],
          money: 12000.0,
          grain: 1400,
          citizens: 1800,
          scientists: 45,
          soldiers: 200,
        });
        n.science.allocation = [15, 15, 25, 15, 15, 15];

        const starter = General.createGeneralUnit({
          id: this._nextGeneralId++,
          name: General.GameData.randomGeneralName(this._rng),
          age: 24,
          skill: 42,
          intelligence: 46,
          speed: 42,
          morale: 92.0,
          alive: true,
        });
        starter.order.type = General.GeneralOrderType.Defend;
        n.generals.push(starter);

        n.plan.grainToSow = Math.min(General.Economy.maxSowableGrain(n), 700);
        n.plan.taxRate = 0.15;

        this._refreshHireMarket(n);
        this._nations.push(n);
      }

      this._logs.push({
        turn: this._turn,
        year: this.currentYear(),
        category: General.LogCategory.Info,
        nationId: -1,
        text: `Year ${this.currentYear()}: ${cfg.nationCount} nations enter the contest for supremacy (seed ${this._seed}, ${General.GameData.difficultyName(cfg.difficulty)}).`,
      });

      this._recordHistory();
    }

    status() { return this._status; }
    turn() { return this._turn; }
    currentYear() { return General.kStartingYear + this._turn; }
    grainPrice() { return this._grainPrice; }
    lastWeatherFactor() { return this._lastWeather; }
    config() { return this._config; }
    map() { return this._map; }
    nations() { return this._nations; }
    playerNation() { return this._nations[this._playerNationId]; }
    playerNationId() { return this._playerNationId; }
    grainPriceHistory() { return this._grainPriceHistory; }
    logs() { return this._logs; }
    lastTurnBattles() { return this._lastTurnBattles; }
    allHistories() { return this._histories; }
    nextGeneralId() { return this._nextGeneralId; }
    rngSeed() { return this._seed; }
    isGodModeEnabled() { return this._godModeEnabled; }

    nationHistory(nationId) {
      if (nationId < 0 || nationId >= this._histories.length) return [];
      return this._histories[nationId];
    }

    logsForTurn(turn) {
      return this._logs.filter((e) => e.turn === turn);
    }

    aliveNationCount() {
      let c = 0;
      for (let i = 0; i < this._nations.length; i++) {
        if (this._nations[i].alive) c++;
      }
      return c;
    }

    _refreshHireMarket(n) {
      n.hireMarket = [];
      if (!n.alive) return;
      n.hireMarket.push(General.GameData.generateCandidate(this._nextGeneralId++, this._rng, this._turn, false));
      n.hireMarket.push(General.GameData.generateCandidate(this._nextGeneralId++, this._rng, this._turn, false));
      n.hireMarket.push(General.GameData.generateCandidate(this._nextGeneralId++, this._rng, this._turn, false));
      n.hireMarket.push(General.GameData.generateCandidate(this._nextGeneralId++, this._rng, this._turn, true));
    }

    hireGeneralFromMarket(nationId, marketIndex) {
      if (nationId < 0 || nationId >= this._nations.length) return { ok: false, error: 'Invalid nation.' };
      const n = this._nations[nationId];
      if (!n.alive || marketIndex < 0 || marketIndex >= n.hireMarket.length) {
        return { ok: false, error: 'Invalid candidate.' };
      }

      const cand = n.hireMarket[marketIndex];
      const cost = General.GameData.generalHireCost(cand);
      if (n.money < cost) {
        return { ok: false, error: `Not enough funds ($${cost} required).` };
      }

      n.money -= cost;
      n.generals.push(cand);
      n.hireMarket.splice(marketIndex, 1);

      this._logs.push({
        turn: this._turn,
        year: this.currentYear(),
        category: General.LogCategory.General,
        nationId,
        text: `${n.name} commissioned Gen. ${cand.name} (Age ${cand.age}, Skill ${cand.skill}, Speed ${cand.speed}, Mind ${cand.intelligence}) for $${cost}.`,
      });
      return { ok: true };
    }

    hireCustomGeneral(nationId, spec) {
      if (nationId < 0 || nationId >= this._nations.length) return { ok: false, error: 'Invalid nation.' };
      const n = this._nations[nationId];
      if (!n.alive) return { ok: false, error: 'Nation eliminated.' };

      const trimmedName = (spec.name || '').trim();
      const g = General.createGeneralUnit({
        id: this._nextGeneralId++,
        name: trimmedName || General.GameData.randomGeneralName(this._rng),
        age: General.clamp(Math.trunc(spec.age || 24), 18, 65),
        skill: General.clamp(Math.trunc(spec.skill || 45), 10, 90),
        speed: General.clamp(Math.trunc(spec.speed || 45), 10, 90),
        intelligence: General.clamp(Math.trunc(spec.intelligence || 45), 10, 90),
        morale: 92.0,
        alive: true,
        order: General.createGeneralOrder(),
      });

      const cost = General.GameData.generalHireCost(g);
      if (n.money < cost) {
        return { ok: false, error: `Not enough funds ($${cost} required).` };
      }

      n.money -= cost;
      n.generals.push(g);
      this._logs.push({
        turn: this._turn,
        year: this.currentYear(),
        category: General.LogCategory.General,
        nationId,
        text: `${n.name} recruited custom Gen. ${g.name} (Age ${g.age}, Skill ${g.skill}, Speed ${g.speed}, Mind ${g.intelligence}) for $${cost}.`,
      });
      return { ok: true };
    }

    dismissGeneral(nationId, generalId) {
      if (nationId < 0 || nationId >= this._nations.length) return false;
      const n = this._nations[nationId];
      for (let i = 0; i < n.generals.length; i++) {
        if (n.generals[i].id === generalId && n.generals[i].alive) {
          const nm = n.generals[i].name;
          n.generals.splice(i, 1);
          this._logs.push({
            turn: this._turn,
            year: this.currentYear(),
            category: General.LogCategory.General,
            nationId,
            text: `${n.name} retired Gen. ${nm} from active duty.`,
          });
          return true;
        }
      }
      return false;
    }

    setScienceAllocation(nationId, trackIndex, value) {
      if (nationId < 0 || nationId >= this._nations.length) return;
      if (trackIndex < 0 || trackIndex >= General.kScienceCount) return;

      const alloc = this._nations[nationId].science.allocation;
      const clamped = General.clamp(Math.round(value), 0, 100);
      const delta = clamped - alloc[trackIndex];
      alloc[trackIndex] = clamped;

      let remaining = -delta;
      if (remaining !== 0) {
        let guard = 0;
        while (remaining !== 0 && guard < 200) {
          let changed = false;
          for (let i = 0; i < General.kScienceCount && remaining !== 0; i++) {
            if (i === trackIndex) continue;
            if (remaining > 0 && alloc[i] < 100) {
              alloc[i]++;
              remaining--;
              changed = true;
            } else if (remaining < 0 && alloc[i] > 0) {
              alloc[i]--;
              remaining++;
              changed = true;
            }
          }
          if (!changed) break;
          guard++;
        }
      }
    }

    equalizeScienceAllocation(nationId) {
      if (nationId < 0 || nationId >= this._nations.length) return;
      this._nations[nationId].science.allocation = [17, 17, 17, 17, 16, 16];
    }

    _clampPlayerPlan(n) {
      n.plan.taxRate = General.clamp(n.plan.taxRate, 0.05, 0.35);

      const maxNew = Math.max(0, n.citizens - 50);
      n.plan.recruitSoldiers = General.clamp(n.plan.recruitSoldiers, -n.soldiers, maxNew);
      const remainingForSci = Math.max(0, maxNew - Math.max(0, n.plan.recruitSoldiers));
      n.plan.recruitScientists = General.clamp(n.plan.recruitScientists, -n.scientists, remainingForSci);

      n.plan.grainDeltaMarket = Math.max(-n.grain, n.plan.grainDeltaMarket);
      if (n.plan.grainDeltaMarket > 0) {
        const affordable = Math.max(0, Math.floor(Math.max(0.0, n.money) / Math.max(1.0, this._grainPrice)));
        n.plan.grainDeltaMarket = Math.min(n.plan.grainDeltaMarket, affordable);
      }

      const availGrain = Math.max(0, n.grain + n.plan.grainDeltaMarket);
      n.plan.grainToSow = General.clamp(n.plan.grainToSow, 0, Math.min(availGrain, General.Economy.maxSowableGrain(n)));
    }

    _applyEconomyAndScience(n, weather, marketDeltaRef) {
      if (!n.alive) return;
      const Economy = General.Economy;

      // 1. Harvest grain sown last turn
      if (n.grainSownLastTurn > 0) {
        const mult = Economy.harvestYieldMultiplier(n, weather);
        const harvest = General.roundHalfAway(n.grainSownLastTurn * mult);
        n.lastHarvest = harvest;
        n.grain += harvest;
        if (n.isHuman) {
          this._logs.push({
            turn: this._turn,
            year: this.currentYear(),
            category: General.LogCategory.Economy,
            nationId: n.id,
            text: `Harvest yielded ${harvest} grain (from ${n.grainSownLastTurn} sown, weather ×${weather.toFixed(2)}).`,
          });
        }
      } else {
        n.lastHarvest = 0.0;
      }

      // 2. Clamp plan safely & apply market trades
      this._clampPlayerPlan(n);
      const trade = n.plan.grainDeltaMarket;
      if (trade !== 0) {
        n.grain += trade;
        const cash = -trade * this._grainPrice;
        n.money += cash;
        n.lastGrainIncome = cash;
        marketDeltaRef.total -= trade;
      } else {
        n.lastGrainIncome = 0.0;
      }

      // 3. Sow grain for next year's harvest
      const sow = General.clamp(n.plan.grainToSow, 0, Math.min(n.grain, Economy.maxSowableGrain(n)));
      n.grain -= sow;
      n.grainSownLastTurn = sow;

      // 4. Recruitment / Demobilization
      if (n.plan.recruitSoldiers !== 0) {
        const cost = Economy.recruitCostSoldiers(n.plan.recruitSoldiers);
        n.citizens -= n.plan.recruitSoldiers;
        n.soldiers += n.plan.recruitSoldiers;
        n.money -= cost;
      }
      if (n.plan.recruitScientists !== 0) {
        const cost = Economy.recruitCostScientists(n.plan.recruitScientists);
        n.citizens -= n.plan.recruitScientists;
        n.scientists += n.plan.recruitScientists;
        n.money -= cost;
      }

      // 5. Taxes, Upkeep & Study tuition
      const actualTax = n.citizens * (14.0 * n.plan.taxRate) * Economy.financeMultiplier(n);
      const upkeep =
        n.soldiers * Economy.soldierUpkeepUnit(n) +
        n.scientists * Economy.scientistUpkeepUnit(n);
      const study = Economy.totalStudyCost(n);

      n.lastTaxIncome = actualTax;
      n.lastUpkeep = upkeep + study;
      n.money += actualTax - upkeep - study;

      if (n.money < 0.0 && !n.godInvincible) {
        n.nationalMorale = Math.max(10.0, n.nationalMorale - 8.0);
        const desert = Math.min(n.soldiers, Math.max(5, Math.ceil(-n.money / 60.0)));
        n.soldiers -= desert;
        n.citizens += desert;
        if (n.isHuman) {
          this._logs.push({
            turn: this._turn,
            year: this.currentYear(),
            category: General.LogCategory.Warning,
            nationId: n.id,
            text: `Treasury deficit ($${Math.trunc(n.money)})! ${desert} unpaid soldiers deserted back to civilian life.`,
          });
        }
      }

      // 6. Feed population
      const need = Math.ceil(
        n.citizens * Economy.kGrainPerCitizen +
        n.scientists * Economy.kGrainPerScientist +
        n.soldiers * Economy.kGrainPerSoldier
      );

      let famine = false;
      if (n.godInvincible) {
        n.grain = Math.max(n.grain - need, 0);
        n.nationalMorale = 100.0;
      } else if (n.grain >= need) {
        n.grain -= need;
        n.nationalMorale = Math.min(100.0, n.nationalMorale + 1.5);
      } else {
        famine = true;
        const deficit = need - n.grain;
        n.grain = 0;
        n.starvationYears++;
        n.nationalMorale = Math.max(10.0, n.nationalMorale - 14.0);
        const deathsCit = Math.min(n.citizens, Math.max(10, deficit * 2));
        const deathsSol = Math.min(n.soldiers, Math.max(2, Math.floor(deficit / 4)));
        const deathsSci = Math.min(n.scientists, Math.max(1, Math.floor(deficit / 8)));
        n.citizens = Math.max(0, n.citizens - deathsCit);
        n.soldiers = Math.max(0, n.soldiers - deathsSol);
        n.scientists = Math.max(0, n.scientists - deathsSci);
        this._logs.push({
          turn: this._turn,
          year: this.currentYear(),
          category: General.LogCategory.Warning,
          nationId: n.id,
          text: `FAMINE in ${n.name}! Short ${deficit} grain — lost ${deathsCit} citizens, ${deathsSol} soldiers, ${deathsSci} scientists.`,
        });
      }

      // 7. Science research
      const totalPts = Economy.sciencePointsPerTurn(n);
      for (let t = 0; t < General.kScienceCount; t++) {
        const share = totalPts * (n.science.allocation[t] / 100.0);
        n.science.points[t] += share;
        let req = Economy.sciencePointsRequiredForNextLevel(n.science.level[t]);
        while (n.science.points[t] >= req && n.science.level[t] < 30) {
          n.science.points[t] -= req;
          n.science.level[t]++;
          req = Economy.sciencePointsRequiredForNextLevel(n.science.level[t]);
          if (n.isHuman) {
            this._logs.push({
              turn: this._turn,
              year: this.currentYear(),
              category: General.LogCategory.Science,
              nationId: n.id,
              text: `Breakthrough! ${General.GameData.scienceTrackName(t)} reached Level ${n.science.level[t]}.`,
            });
          }
        }
      }

      // 8. Population growth
      this._updatePopulationGrowth(n, famine);
    }

    _updatePopulationGrowth(n, hadFamine) {
      if (!n.alive || hadFamine) return;
      const cap = General.Economy.populationCap(n);
      const total = General.nationTotalPopulation(n);
      if (total >= cap) return;

      const growthLvl = n.science.level[General.ScienceTrack.NaturalGrowth];
      let rate = 0.032 + (growthLvl - 1) * 0.011;
      if (n.plan.taxRate > 0.22) rate -= 0.012;
      if (n.plan.taxRate < 0.12) rate += 0.008;
      rate = Math.max(0.008, rate);

      const gain = Math.min(cap - total, Math.max(1, General.roundHalfAway(total * rate)));
      n.citizens += gain;
    }

    _updateGeneralsAfterTurn(n) {
      if (!n.alive) return;

      for (let i = 0; i < n.generals.length; i++) {
        const g = n.generals[i];
        if (!g.alive) continue;

        g.age++;

        const youthRec = General.clamp(1.25 - (g.age - 20) * 0.01, 0.70, 1.25);
        if (g.order.type === General.GeneralOrderType.Rest) {
          g.morale = Math.min(100.0, g.morale + 14.0 * youthRec);
        } else if (g.order.type === General.GeneralOrderType.Defend) {
          g.morale = Math.min(100.0, g.morale + 6.0 * youthRec);
        } else if (g.order.type === General.GeneralOrderType.Study) {
          g.morale = Math.min(100.0, g.morale + 4.0 * youthRec);
          const gain = Math.max(1, General.roundHalfAway(1.5 + g.intelligence / 28.0));
          switch (g.order.studyFocus) {
            case General.StudyFocus.Skill:
              g.skill = Math.min(100, g.skill + gain);
              break;
            case General.StudyFocus.Speed:
              g.speed = Math.min(100, g.speed + gain);
              break;
            case General.StudyFocus.Intelligence:
              g.intelligence = Math.min(100, g.intelligence + Math.max(1, gain - 1));
              break;
          }
          if (n.isHuman) {
            const statName =
              g.order.studyFocus === General.StudyFocus.Skill
                ? 'Skill'
                : g.order.studyFocus === General.StudyFocus.Speed
                  ? 'Speed'
                  : 'Intelligence';
            this._logs.push({
              turn: this._turn,
              year: this.currentYear(),
              category: General.LogCategory.General,
              nationId: n.id,
              text: `Gen. ${g.name} completed studies (+${gain} ${statName}).`,
            });
          }
        }

        if (g.age >= 58 && !n.godInvincible) {
          const deathChance = Math.min(0.45, (g.age - 57) * 0.032);
          if (this._rng.nextFloat() < deathChance) {
            g.alive = false;
            this._logs.push({
              turn: this._turn,
              year: this.currentYear(),
              category: General.LogCategory.General,
              nationId: n.id,
              text: `Gen. ${g.name} of ${n.name} passed away at age ${g.age}.`,
            });
          }
        }

        if (g.order.type === General.GeneralOrderType.Attack) {
          g.order.type = General.GeneralOrderType.Defend;
          g.order.targetNationId = -1;
          g.order.assignedSoldiers = 0;
        }
      }

      n.generals = n.generals.filter((g) => g.alive);
    }

    advanceTurn() {
      if (this._status !== General.GameStatus.Running) return;

      this._lastTurnBattles = [];

      // 1. AI plans its turn fairly
      for (let i = 0; i < this._nations.length; i++) {
        const n = this._nations[i];
        if (!n.isHuman && n.alive) {
          General.AiController.planNationTurn(
            n,
            this._nations,
            this._map,
            this._grainPrice,
            this._config.difficulty,
            this._turn,
            this._rng
          );
        }
      }

      // Advance calendar
      this._turn++;

      // Weather affects everyone equally
      this._lastWeather = Math.round(this._rng.real(0.88, 1.14) * 100.0) / 100.0;

      // 2. Economy, harvest, upkeep, feeding, science, growth
      const marketDeltaRef = { total: 0 };
      for (let i = 0; i < this._nations.length; i++) {
        if (this._nations[i].alive) {
          this._applyEconomyAndScience(this._nations[i], this._lastWeather, marketDeltaRef);
        }
      }

      // 3. Simultaneous Combat Resolution
      const battles = General.Combat.resolveAllBattles(
        this._nations,
        this._map,
        this._rng,
        this._turn,
        this._logs
      );
      for (let i = 0; i < battles.length; i++) {
        const br = battles[i];
        this._lastTurnBattles.push({
          turn: this._turn,
          attackerId: br.attackerNationId,
          defenderId: br.defenderNationId,
          attackerWon: br.attackerWon,
          landCaptured: br.landCaptured,
        });
      }

      // 4. Generals aging, study, morale & market refresh
      for (let i = 0; i < this._nations.length; i++) {
        const n = this._nations[i];
        if (!n.alive) continue;
        this._updateGeneralsAfterTurn(n);
        this._refreshHireMarket(n);
        if (n.isHuman) {
          n.plan.grainDeltaMarket = 0;
          n.plan.recruitSoldiers = 0;
          n.plan.recruitScientists = 0;
          const autoSow = Math.min(
            General.Economy.maxSowableGrain(n),
            Math.max(0, n.grain - General.Economy.grainNeededToFeed(n))
          );
          n.plan.grainToSow = autoSow;
        }
      }

      // 5. Update dynamic grain price
      this._grainPrice = General.Economy.nextGrainPrice(this._grainPrice, marketDeltaRef.total, this._rng);

      // 6. Check victory / defeat
      const aliveCount = this.aliveNationCount();
      if (!this.playerNation().alive) {
        this._status = General.GameStatus.PlayerDefeat;
        this._logs.push({
          turn: this._turn,
          year: this.currentYear(),
          category: General.LogCategory.Eliminated,
          nationId: this._playerNationId,
          text: `Your empire has fallen in ${this.currentYear()}. Better luck in your next campaign!`,
        });
      } else if (aliveCount === 1) {
        this._status = General.GameStatus.PlayerVictory;
        this._logs.push({
          turn: this._turn,
          year: this.currentYear(),
          category: General.LogCategory.Victory,
          nationId: this._playerNationId,
          text: `VICTORY! ${this.playerNation().name} united the entire continent in ${this.currentYear()}!`,
        });
      }

      this._recordHistory();
    }

    _recordHistory() {
      this._grainPriceHistory.push(this._grainPrice);
      for (let i = 0; i < this._nations.length; i++) {
        const n = this._nations[i];
        this._histories[i].push({
          turn: this._turn,
          land: n.alive ? n.land : 0,
          population: n.alive ? General.nationTotalPopulation(n) : 0,
          money: n.alive ? n.money : 0.0,
          soldiers: n.alive ? n.soldiers : 0,
          scienceTotal: n.alive ? General.nationTotalScienceLevel(n) : 0,
          grain: n.alive ? n.grain : 0,
        });
      }
    }

    loadState(state) {
      this._config = state.config;
      this._turn = state.turn;
      this._grainPrice = state.grainPrice;
      this._lastWeather = state.lastWeather;
      this._status = state.status;
      this._playerNationId = state.playerNationId;
      this._nextGeneralId = state.nextGeneralId;
      this._seed = state.seed >>> 0;
      this._rng.seed((this._seed ^ Math.imul(this._turn, 2654435761)) >>> 0);
      this._map = state.map;
      this._nations = state.nations;
      this._histories = state.histories;
      this._grainPriceHistory = state.grainPriceHistory;
      this._logs = state.logs;
      this._lastTurnBattles = [];
    }

    // --- Hidden God Mode Actions ---
    setGodModeEnabled(enabled) {
      this._godModeEnabled = !!enabled;
      if (!enabled && this.playerNation()) {
        this.playerNation().godInvincible = false;
      }
    }

    godAddResources(money, grain, citizens, soldiers, scientists) {
      const p = this.playerNation();
      if (!p || !p.alive) return;
      p.money += money;
      p.grain += grain;
      p.citizens += citizens;
      p.soldiers += soldiers;
      p.scientists += scientists;
    }

    godBoostScience(addLevels) {
      const p = this.playerNation();
      if (!p || !p.alive) return;
      for (let i = 0; i < General.kScienceCount; i++) {
        p.science.level[i] = General.clamp(p.science.level[i] + addLevels, 1, 30);
      }
    }

    godSpawnLegendGeneral() {
      const p = this.playerNation();
      if (!p || !p.alive) return;
      const legend = General.createGeneralUnit({
        id: this._nextGeneralId++,
        name: 'Archon ' + General.GameData.randomGeneralName(this._rng),
        age: 20,
        skill: 99,
        speed: 99,
        intelligence: 99,
        morale: 100.0,
        alive: true,
      });
      legend.order.type = General.GeneralOrderType.Defend;
      p.generals.push(legend);
    }

    godRestoreMorale() {
      const p = this.playerNation();
      if (!p || !p.alive) return;
      p.nationalMorale = 100.0;
      for (let i = 0; i < p.generals.length; i++) {
        if (p.generals[i].alive) p.generals[i].morale = 100.0;
      }
    }

    godSetInvincible(invincible) {
      const p = this.playerNation();
      if (!p) return;
      p.godInvincible = !!invincible;
      if (invincible) this._godModeEnabled = true;
    }

    godAnnexNation(targetNationId) {
      if (targetNationId < 0 || targetNationId >= this._nations.length || targetNationId === this._playerNationId) {
        return false;
      }
      const p = this.playerNation();
      const target = this._nations[targetNationId];
      if (!p.alive || !target.alive) return false;

      for (let y = 0; y < this._map.height(); y++) {
        for (let x = 0; x < this._map.width(); x++) {
          if (this._map.cellOwner(x, y) === targetNationId) {
            this._map.setCellOwner(x, y, this._playerNationId);
          }
        }
      }
      p.land = this._map.countCells(this._playerNationId);
      p.grain += target.grain;
      p.money += Math.max(0.0, target.money);
      p.citizens += target.citizens;

      target.land = 0;
      target.grain = 0;
      target.money = 0.0;
      target.citizens = 0;
      target.soldiers = 0;
      target.scientists = 0;
      target.alive = false;
      target.eliminatedTurn = this._turn;

      this._logs.push({
        turn: this._turn,
        year: this.currentYear(),
        category: General.LogCategory.Eliminated,
        nationId: targetNationId,
        text: `${target.name} surrendered completely to ${p.name}.`,
      });

      if (this.aliveNationCount() === 1) {
        this._status = General.GameStatus.PlayerVictory;
      }
      return true;
    }

    godWeakenNation(targetNationId) {
      if (targetNationId < 0 || targetNationId >= this._nations.length || targetNationId === this._playerNationId) {
        return false;
      }
      const target = this._nations[targetNationId];
      if (!target.alive) return false;
      target.soldiers = Math.max(10, Math.floor(target.soldiers / 4));
      target.grain = Math.max(0, Math.floor(target.grain / 4));
      target.money *= 0.25;
      target.nationalMorale = 25.0;
      for (let i = 0; i < target.generals.length; i++) {
        target.generals[i].morale = 25.0;
      }
      return true;
    }

    godAnnexAllRivals() {
      for (let i = 0; i < this._nations.length; i++) {
        if (i !== this._playerNationId && this._nations[i].alive) {
          this.godAnnexNation(i);
        }
      }
    }
  }

  General.GameEngine = GameEngine;
})(typeof globalThis !== 'undefined' ? globalThis : window);
