(function (root) {
  'use strict';
  const General = (root.General = root.General || {});

  const Economy = {
    kSoldierRecruitCost: 100.0,
    kScientistRecruitCost: 120.0,
    kSoldierUpkeep: 16.0,
    kScientistUpkeep: 22.0,
    kGrainPerCitizen: 0.20,
    kGrainPerScientist: 0.25,
    kGrainPerSoldier: 0.35,

    agricultureMultiplier(n) {
      const lvl = n.science.level[General.ScienceTrack.Agriculture];
      return 1.0 + (lvl - 1) * 0.14;
    },

    financeMultiplier(n) {
      const lvl = n.science.level[General.ScienceTrack.Finance];
      return 1.0 + (lvl - 1) * 0.13;
    },

    maxSowableGrain(n) {
      const agLvl = n.science.level[General.ScienceTrack.Agriculture];
      const landCap = n.land * 14.0 * Economy.agricultureMultiplier(n);
      const laborCap = Math.max(0, n.citizens) * 0.85 * (1.0 + (agLvl - 1) * 0.08);
      return Math.max(0, Math.floor(Math.min(landCap, laborCap)));
    },

    grainNeededToFeed(n) {
      const projectedSoldiers = Math.max(0, n.soldiers + n.plan.recruitSoldiers);
      const projectedScientists = Math.max(0, n.scientists + n.plan.recruitScientists);
      const projectedCitizens = Math.max(0, n.citizens - n.plan.recruitSoldiers - n.plan.recruitScientists);
      const need =
        projectedCitizens * Economy.kGrainPerCitizen +
        projectedScientists * Economy.kGrainPerScientist +
        projectedSoldiers * Economy.kGrainPerSoldier;
      return Math.max(0, Math.ceil(need));
    },

    populationCap(n) {
      const densityLvl = n.science.level[General.ScienceTrack.PopulationDensity];
      return General.roundHalfAway(n.land * (36.0 + (densityLvl - 1) * 14.0));
    },

    harvestYieldMultiplier(n, weatherFactor = 1.0) {
      const agLvl = n.science.level[General.ScienceTrack.Agriculture];
      return (2.0 + (agLvl - 1) * 0.15) * weatherFactor;
    },

    soldierUpkeepUnit(n) {
      const finLvl = n.science.level[General.ScienceTrack.Finance];
      return Economy.kSoldierUpkeep * Math.max(0.55, 1.0 - (finLvl - 1) * 0.05);
    },

    scientistUpkeepUnit(n) {
      const finLvl = n.science.level[General.ScienceTrack.Finance];
      return Economy.kScientistUpkeep * Math.max(0.55, 1.0 - (finLvl - 1) * 0.05);
    },

    recruitCostSoldiers(delta) {
      if (delta > 0) return delta * Economy.kSoldierRecruitCost;
      return delta * 20.0;
    },

    recruitCostScientists(delta) {
      if (delta > 0) return delta * Economy.kScientistRecruitCost;
      return delta * 25.0;
    },

    totalStudyCost(n) {
      let sum = 0.0;
      for (let i = 0; i < n.generals.length; i++) {
        const g = n.generals[i];
        if (g.alive && g.order.type === General.GeneralOrderType.Study) {
          sum += General.GameData.generalStudyCost(g);
        }
      }
      return sum;
    },

    expectedTaxIncome(n) {
      const projectedCitizens = Math.max(0, n.citizens - n.plan.recruitSoldiers - n.plan.recruitScientists);
      const basePerCitizen = 14.0 * n.plan.taxRate;
      return projectedCitizens * basePerCitizen * Economy.financeMultiplier(n);
    },

    sciencePointsPerTurn(n) {
      const sciLvl = n.science.level[General.ScienceTrack.ScienceLevel];
      const mult = 1.0 + (sciLvl - 1) * 0.22;
      return n.scientists * 1.15 * mult;
    },

    sciencePointsRequiredForNextLevel(currentLevel) {
      return General.roundHalfAway(95.0 * Math.pow(1.42, currentLevel - 1));
    },

    computeForecast(n, grainPrice, expectedWeather = 1.0) {
      const maxSowable = Economy.maxSowableGrain(n);
      const expectedHarvest = n.plan.grainToSow * Economy.harvestYieldMultiplier(n, expectedWeather);
      const grainNeededToFeed = Economy.grainNeededToFeed(n);

      const availableBeforeFeed = n.grain + n.plan.grainDeltaMarket;
      const actualSow = General.clamp(n.plan.grainToSow, 0, Math.min(maxSowable, Math.max(0, availableBeforeFeed)));
      const grainAfterMarketAndSow = availableBeforeFeed - actualSow;
      const expectedGrainSurplus = grainAfterMarketAndSow - grainNeededToFeed;
      const famineWarning = expectedGrainSurplus < 0;

      const expectedTaxIncome = Economy.expectedTaxIncome(n);
      const expectedGrainCash = -n.plan.grainDeltaMarket * grainPrice;
      const expectedRecruitCost =
        Economy.recruitCostSoldiers(n.plan.recruitSoldiers) +
        Economy.recruitCostScientists(n.plan.recruitScientists);
      const expectedStudyCost = Economy.totalStudyCost(n);

      const projSoldiers = Math.max(0, n.soldiers + n.plan.recruitSoldiers);
      const projScientists = Math.max(0, n.scientists + n.plan.recruitScientists);
      const expectedUpkeep =
        projSoldiers * Economy.soldierUpkeepUnit(n) +
        projScientists * Economy.scientistUpkeepUnit(n);

      const projectedMoney =
        n.money +
        expectedTaxIncome +
        expectedGrainCash -
        expectedRecruitCost -
        expectedUpkeep -
        expectedStudyCost;
      const bankruptcyWarning = projectedMoney < 0.0;

      const populationCap = Economy.populationCap(n);
      const growthLvl = n.science.level[General.ScienceTrack.NaturalGrowth];
      const growthRate = 0.032 + (growthLvl - 1) * 0.011;
      const taxPenalty = n.plan.taxRate > 0.22 ? -1 : 0;
      const effectiveRate = Math.max(0.008, growthRate + taxPenalty * 0.012);
      const currentPop = General.nationTotalPopulation(n);

      let projectedGrowth = 0;
      if (famineWarning) {
        projectedGrowth = expectedGrainSurplus * 2;
      } else if (currentPop < populationCap) {
        projectedGrowth = Math.min(populationCap - currentPop, General.roundHalfAway(currentPop * effectiveRate));
      }

      return {
        expectedHarvest,
        maxSowable,
        grainNeededToFeed,
        grainAfterMarketAndSow,
        expectedGrainSurplus,
        expectedTaxIncome,
        expectedGrainCash,
        expectedRecruitCost,
        expectedUpkeep,
        expectedStudyCost,
        projectedMoney,
        populationCap,
        projectedGrowth,
        famineWarning,
        bankruptcyWarning,
      };
    },

    nextGrainPrice(currentPrice, totalSurplusDelta, rng) {
      const noise = rng.normal(0.0, 0.75);
      const meanReversion = (8.8 - currentPrice) * 0.22;
      const marketPressure = -General.clamp(totalSurplusDelta / 4500.0, -1.8, 1.8);
      const next = currentPrice + meanReversion + marketPressure + noise;
      return General.clamp(Math.round(next * 100.0) / 100.0, 3.50, 18.00);
    },
  };

  General.Economy = Economy;
})(typeof globalThis !== 'undefined' ? globalThis : window);
