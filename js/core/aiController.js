(function (root) {
  'use strict';
  const General = (root.General = root.General || {});

  const AiController = {
    planNationTurn(ai, allNations, map, grainPrice, difficulty, turn, rng) {
      if (!ai.alive) return;

      const Economy = General.Economy;
      const GameData = General.GameData;

      // Reset previous plan
      ai.plan = General.createPlannedEconomy();
      ai.plan.taxRate = ai.personality === General.AiPersonality.Militarist ? 0.17 : 0.14;

      const caution =
        difficulty === General.Difficulty.Normal
          ? 1.28
          : difficulty === General.Difficulty.Classic
            ? 1.05
            : 0.96;

      // 1. Science allocation
      if (turn <= 4) {
        ai.science.allocation = [15, 15, 32, 14, 6, 18];
      } else {
        switch (ai.personality) {
          case General.AiPersonality.Agrarian:
            ai.science.allocation = [18, 16, 30, 16, 8, 12];
            break;
          case General.AiPersonality.Scientific:
            ai.science.allocation = [14, 14, 18, 14, 10, 30];
            break;
          case General.AiPersonality.Militarist:
            ai.science.allocation = [12, 14, 18, 14, 28, 14];
            break;
          case General.AiPersonality.Opportunist:
            ai.science.allocation = [14, 15, 22, 18, 16, 15];
            break;
          default:
            ai.science.allocation = [16, 16, 22, 15, 15, 16];
            break;
        }
      }

      // 2. Smart Grain Strategy
      const needToFeed = Economy.grainNeededToFeed(ai);
      const maxSow = Economy.maxSowableGrain(ai);
      const safetyBuffer = Math.ceil(needToFeed * 1.15);

      let targetSow = Math.min(maxSow, Math.max(0, ai.grain - needToFeed));
      if (ai.grain < safetyBuffer + 120) {
        const deficit = safetyBuffer + 180 - ai.grain;
        const affordable = Math.max(0, Math.floor((ai.money * 0.65) / Math.max(1.0, grainPrice)));
        const buy = Math.min(deficit, affordable);
        ai.plan.grainDeltaMarket = buy;
        targetSow = Math.min(maxSow, Math.max(0, ai.grain + buy - needToFeed));
      } else {
        const surplusAfterSow = ai.grain - safetyBuffer - targetSow;
        if (surplusAfterSow > 0) {
          const sellFrac = grainPrice >= 10.5 ? 0.92 : grainPrice >= 8.0 ? 0.65 : 0.35;
          ai.plan.grainDeltaMarket = -Math.floor(surplusAfterSow * sellFrac);
        }
      }
      ai.plan.grainToSow = General.clamp(targetSow, 0, maxSow);

      // 3. Available cash budget
      const baseForecast = Economy.computeForecast(ai, grainPrice);
      let spendable = Math.max(0.0, baseForecast.projectedMoney - 900.0);

      // 4. Hire a General if needed
      const aliveGens = General.nationAliveGeneralCount(ai);
      const desiredGens = General.clamp(
        1 + Math.floor(ai.land / 65),
        1,
        difficulty === General.Difficulty.Normal ? 2 : 4
      );
      if (aliveGens < desiredGens && ai.hireMarket.length > 0) {
        let bestIdx = -1;
        let bestValue = -1.0;
        for (let i = 0; i < ai.hireMarket.length; i++) {
          const cand = ai.hireMarket[i];
          const cost = GameData.generalHireCost(cand);
          if (cost > spendable * 0.85 && aliveGens > 0) continue;
          if (cost > ai.money + Math.max(0.0, baseForecast.expectedGrainCash) - 400.0) continue;
          const score =
            ((cand.skill * 1.3 + cand.speed * 1.2 + cand.intelligence * 0.9) *
              (1.3 - Math.max(0, cand.age - 20) * 0.012)) /
            Math.max(500.0, cost);
          if (score > bestValue) {
            bestValue = score;
            bestIdx = i;
          }
        }
        if (bestIdx >= 0) {
          const hired = ai.hireMarket[bestIdx];
          const cost = GameData.generalHireCost(hired);
          if (ai.money + Math.max(0.0, baseForecast.expectedGrainCash) >= cost + 300.0) {
            ai.money -= cost;
            spendable = Math.max(0.0, spendable - cost);
            ai.generals.push(hired);
            ai.hireMarket.splice(bestIdx, 1);
          }
        }
      }

      // 5. Population specialization
      const adjIds = map.neighborsOf(ai.id);
      const neighbors = adjIds.length;
      const maxSafeRecruit = Math.max(0, Math.trunc(ai.citizens * 0.35));

      let strongestNeighborArmy = 120;
      for (let i = 0; i < adjIds.length; i++) {
        const nid = adjIds[i];
        if (allNations[nid].alive) {
          strongestNeighborArmy = Math.max(strongestNeighborArmy, allNations[nid].soldiers);
        }
      }

      let soldierTargetRatio = 0.14;
      let sciTargetRatio = 0.06;
      if (ai.personality === General.AiPersonality.Militarist) {
        soldierTargetRatio = 0.22;
        sciTargetRatio = 0.04;
      } else if (ai.personality === General.AiPersonality.Scientific) {
        soldierTargetRatio = 0.12;
        sciTargetRatio = 0.11;
      } else if (ai.personality === General.AiPersonality.Agrarian) {
        soldierTargetRatio = 0.11;
        sciTargetRatio = 0.08;
      }

      const totalPop = General.nationTotalPopulation(ai);
      const desiredSoldiers = Math.max(
        Math.trunc(totalPop * soldierTargetRatio),
        Math.trunc(strongestNeighborArmy * 0.72)
      );
      const desiredScientists = Math.trunc(totalPop * sciTargetRatio);

      const needSoldiers = General.clamp(desiredSoldiers - ai.soldiers, 0, maxSafeRecruit);
      const needScientists = General.clamp(desiredScientists - ai.scientists, 0, Math.floor(maxSafeRecruit / 2));

      if (baseForecast.projectedMoney < 0.0 && ai.soldiers > 60) {
        const disband = Math.min(ai.soldiers - 40, Math.ceil(-baseForecast.projectedMoney / 30.0));
        ai.plan.recruitSoldiers = -Math.max(0, disband);
      } else if (spendable > 350.0) {
        const solBudget = spendable * (neighbors > 0 ? 0.62 : 0.30);
        const canBuySol = Math.floor(solBudget / Economy.kSoldierRecruitCost);
        ai.plan.recruitSoldiers = Math.min(needSoldiers, canBuySol);
        spendable = Math.max(0.0, spendable - ai.plan.recruitSoldiers * Economy.kSoldierRecruitCost);

        const canBuySci = Math.floor((spendable * 0.55) / Economy.kScientistRecruitCost);
        ai.plan.recruitScientists = Math.min(
          needScientists,
          Math.min(canBuySci, Math.max(0, maxSafeRecruit - ai.plan.recruitSoldiers))
        );
      }

      // 6. General Orders
      let bestTargetId = -1;
      let bestTargetScore = -1.0;

      for (let i = 0; i < adjIds.length; i++) {
        const nid = adjIds[i];
        const rival = allNations[nid];
        if (!rival.alive) continue;
        const ratio = ai.soldiers / Math.max(30.0, rival.soldiers);
        if (ratio >= caution) {
          const score = ratio * (1.0 + rival.land * 0.005);
          if (score > bestTargetScore) {
            bestTargetScore = score;
            bestTargetId = nid;
          }
        }
      }

      let remainingPool = ai.soldiers + Math.max(0, ai.plan.recruitSoldiers);
      let launchedAttack = false;

      for (let i = 0; i < ai.generals.length; i++) {
        const g = ai.generals[i];
        if (!g.alive) continue;
        g.order = General.createGeneralOrder();

        if (g.morale < 52.0) {
          g.order.type = General.GeneralOrderType.Rest;
          continue;
        }

        if (!launchedAttack && bestTargetId >= 0 && turn >= 2 && remainingPool >= 90 && g.morale >= 68.0) {
          const sendFrac = ai.personality === General.AiPersonality.Militarist ? 0.72 : 0.60;
          const commit = Math.min(remainingPool - 25, Math.max(50, Math.trunc(remainingPool * sendFrac)));
          if (commit >= 40) {
            g.order.type = General.GeneralOrderType.Attack;
            g.order.targetNationId = bestTargetId;
            g.order.assignedSoldiers = commit;
            remainingPool -= commit;
            launchedAttack = true;
            continue;
          }
        }

        const studyCost = GameData.generalStudyCost(g);
        if (g.age <= 50 && g.skill < 82 && spendable > studyCost + 450.0 && rng.nextFloat() < 0.45) {
          g.order.type = General.GeneralOrderType.Study;
          g.order.studyFocus = g.speed < g.skill - 10 ? General.StudyFocus.Speed : General.StudyFocus.Skill;
          spendable -= studyCost;
        } else if (g.morale < 80.0) {
          g.order.type = General.GeneralOrderType.Rest;
        } else {
          g.order.type = General.GeneralOrderType.Defend;
        }
      }
    },
  };

  General.AiController = AiController;
})(typeof globalThis !== 'undefined' ? globalThis : window);
