(function (root) {
  'use strict';
  const General = (root.General = root.General || {});

  function generalToJson(g) {
    return {
      id: g.id,
      name: g.name,
      age: g.age,
      skill: g.skill,
      intelligence: g.intelligence,
      speed: g.speed,
      morale: g.morale,
      battlesWon: g.battlesWon,
      battlesLost: g.battlesLost,
      landConquered: g.landConquered,
      alive: g.alive,
      order: {
        type: g.order.type,
        target: g.order.targetNationId,
        soldiers: g.order.assignedSoldiers,
        focus: g.order.studyFocus,
      },
    };
  }

  function generalFromJson(o) {
    const ord = o.order || {};
    return General.createGeneralUnit({
      id: Number(o.id || 0),
      name: String(o.name || ''),
      age: o.age !== undefined ? Number(o.age) : 25,
      skill: o.skill !== undefined ? Number(o.skill) : 40,
      intelligence: o.intelligence !== undefined ? Number(o.intelligence) : 40,
      speed: o.speed !== undefined ? Number(o.speed) : 40,
      morale: o.morale !== undefined ? Number(o.morale) : 90.0,
      battlesWon: Number(o.battlesWon || 0),
      battlesLost: Number(o.battlesLost || 0),
      landConquered: Number(o.landConquered || 0),
      alive: o.alive !== undefined ? Boolean(o.alive) : true,
      order: {
        type: Number(ord.type || 0),
        targetNationId: ord.target !== undefined ? Number(ord.target) : -1,
        assignedSoldiers: Number(ord.soldiers || 0),
        studyFocus: Number(ord.focus || 0),
      },
    });
  }

  const Serialization = {
    /**
     * Exact JSON schema compatible with Qt 6 edition Serialization.cpp
     */
    toJsonString(engine) {
      const cfg = engine.config();
      const rootObj = {
        version: 1,
        turn: engine.turn(),
        grainPrice: engine.grainPrice(),
        lastWeather: engine.lastWeatherFactor(),
        status: engine.status(),
        playerNationId: engine.playerNationId(),
        nextGeneralId: engine.nextGeneralId(),
        seed: engine.rngSeed(),
        config: {
          playerNationName: cfg.playerNationName,
          playerColor: cfg.playerColor,
          nationCount: cfg.nationCount,
          difficulty: cfg.difficulty,
          mapWidth: cfg.mapWidth,
          mapHeight: cfg.mapHeight,
          seed: cfg.seed,
        },
        map: {
          width: engine.map().width(),
          height: engine.map().height(),
          cells: engine.map().rawCells(),
        },
        nations: engine.nations().map((n) => ({
          id: n.id,
          name: n.name,
          color: n.color,
          isHuman: n.isHuman,
          alive: n.alive,
          eliminatedTurn: n.eliminatedTurn,
          personality: n.personality,
          land: n.land,
          money: n.money,
          grain: n.grain,
          grainSownLastTurn: n.grainSownLastTurn,
          citizens: n.citizens,
          scientists: n.scientists,
          soldiers: n.soldiers,
          totalBattlesWon: n.totalBattlesWon,
          totalBattlesLost: n.totalBattlesLost,
          starvationYears: n.starvationYears,
          nationalMorale: n.nationalMorale,
          lastHarvest: n.lastHarvest,
          lastTaxIncome: n.lastTaxIncome,
          lastUpkeep: n.lastUpkeep,
          lastGrainIncome: n.lastGrainIncome,
          sciPoints: n.science.points.slice(0, General.kScienceCount),
          sciLevel: n.science.level.slice(0, General.kScienceCount),
          sciAlloc: n.science.allocation.slice(0, General.kScienceCount),
          plan: {
            grainToSow: n.plan.grainToSow,
            grainDeltaMarket: n.plan.grainDeltaMarket,
            recruitSoldiers: n.plan.recruitSoldiers,
            recruitScientists: n.plan.recruitScientists,
            taxRate: n.plan.taxRate,
          },
          generals: n.generals.map(generalToJson),
          hireMarket: n.hireMarket.map(generalToJson),
        })),
        histories: engine.allHistories().map((nh) =>
          nh.map((hp) => ({
            t: hp.turn,
            l: hp.land,
            p: hp.population,
            m: hp.money,
            s: hp.soldiers,
            sc: hp.scienceTotal,
            g: hp.grain,
          }))
        ),
        grainPriceHistory: engine.grainPriceHistory().slice(),
        logs: engine.logs().map((entry) => ({
          t: entry.turn,
          y: entry.year,
          c: entry.category,
          n: entry.nationId,
          msg: entry.text,
        })),
      };

      return JSON.stringify(rootObj);
    },

    fromJsonString(engine, jsonText) {
      let data;
      try {
        data = JSON.parse(jsonText);
      } catch (e) {
        return { ok: false, error: `Invalid save file: ${e.message}` };
      }

      if (!data || typeof data !== 'object') {
        return { ok: false, error: 'Invalid save file format.' };
      }

      const cfgObj = data.config || {};
      const cfg = General.createGameConfig({
        playerNationName: String(cfgObj.playerNationName || 'Republic'),
        playerColor: String(cfgObj.playerColor || '#2ea0dc'),
        nationCount: Number(cfgObj.nationCount || 8),
        difficulty: Number(cfgObj.difficulty !== undefined ? cfgObj.difficulty : 1),
        mapWidth: Number(cfgObj.mapWidth || 44),
        mapHeight: Number(cfgObj.mapHeight || 28),
        seed: Number(cfgObj.seed || 0) >>> 0,
      });

      const mapObj = data.map || {};
      const mw = Number(mapObj.width || 0);
      const mh = Number(mapObj.height || 0);
      const cells = Array.isArray(mapObj.cells) ? mapObj.cells.map((v) => Number(v)) : [];
      if (mw <= 0 || mh <= 0 || cells.length !== mw * mh) {
        return { ok: false, error: 'Corrupted map data in save file.' };
      }
      const map = new General.WorldMap();
      map.setRawCells(mw, mh, cells);

      const nationsArr = Array.isArray(data.nations) ? data.nations : [];
      if (nationsArr.length === 0) {
        return { ok: false, error: 'Save file contains no nations.' };
      }

      const nations = nationsArr.map((no) => {
        const n = General.createNation({
          id: Number(no.id || 0),
          name: String(no.name || ''),
          color: String(no.color || '#2ea0dc'),
          isHuman: Boolean(no.isHuman),
          alive: no.alive !== undefined ? Boolean(no.alive) : true,
          eliminatedTurn: no.eliminatedTurn !== undefined ? Number(no.eliminatedTurn) : -1,
          personality: Number(no.personality || 0),
          land: Number(no.land || 0),
          money: Number(no.money || 0),
          grain: Number(no.grain || 0),
          grainSownLastTurn: Number(no.grainSownLastTurn || 0),
          citizens: Number(no.citizens || 0),
          scientists: Number(no.scientists || 0),
          soldiers: Number(no.soldiers || 0),
          totalBattlesWon: Number(no.totalBattlesWon || 0),
          totalBattlesLost: Number(no.totalBattlesLost || 0),
          starvationYears: Number(no.starvationYears || 0),
          nationalMorale: no.nationalMorale !== undefined ? Number(no.nationalMorale) : 85.0,
          lastHarvest: Number(no.lastHarvest || 0),
          lastTaxIncome: Number(no.lastTaxIncome || 0),
          lastUpkeep: Number(no.lastUpkeep || 0),
          lastGrainIncome: Number(no.lastGrainIncome || 0),
        });

        const sciPts = Array.isArray(no.sciPoints) ? no.sciPoints : [];
        const sciLvl = Array.isArray(no.sciLevel) ? no.sciLevel : [];
        const sciAlloc = Array.isArray(no.sciAlloc) ? no.sciAlloc : [];
        for (let i = 0; i < General.kScienceCount; i++) {
          if (i < sciPts.length) n.science.points[i] = Number(sciPts[i]);
          if (i < sciLvl.length) n.science.level[i] = Number(sciLvl[i]);
          if (i < sciAlloc.length) n.science.allocation[i] = Number(sciAlloc[i]);
        }

        const pl = no.plan || {};
        n.plan = General.createPlannedEconomy({
          grainToSow: Number(pl.grainToSow || 0),
          grainDeltaMarket: Number(pl.grainDeltaMarket || 0),
          recruitSoldiers: Number(pl.recruitSoldiers || 0),
          recruitScientists: Number(pl.recruitScientists || 0),
          taxRate: pl.taxRate !== undefined ? Number(pl.taxRate) : 0.15,
        });

        n.generals = Array.isArray(no.generals) ? no.generals.map(generalFromJson) : [];
        n.hireMarket = Array.isArray(no.hireMarket) ? no.hireMarket.map(generalFromJson) : [];
        return n;
      });

      const histories = (Array.isArray(data.histories) ? data.histories : []).map((nh) =>
        (Array.isArray(nh) ? nh : []).map((o) => ({
          turn: Number(o.t || 0),
          land: Number(o.l || 0),
          population: Number(o.p || 0),
          money: Number(o.m || 0),
          soldiers: Number(o.s || 0),
          scienceTotal: Number(o.sc || 0),
          grain: Number(o.g || 0),
        }))
      );

      const grainPriceHistory = Array.isArray(data.grainPriceHistory)
        ? data.grainPriceHistory.map((v) => Number(v))
        : [];

      const logs = (Array.isArray(data.logs) ? data.logs : []).map((lo) => ({
        turn: Number(lo.t || 0),
        year: Number(lo.y || General.kStartingYear),
        category: Number(lo.c || 0),
        nationId: lo.n !== undefined ? Number(lo.n) : -1,
        text: String(lo.msg || ''),
      }));

      engine.loadState({
        config: cfg,
        turn: data.turn !== undefined ? Number(data.turn) : 1,
        grainPrice: data.grainPrice !== undefined ? Number(data.grainPrice) : 8.5,
        lastWeather: data.lastWeather !== undefined ? Number(data.lastWeather) : 1.0,
        status: data.status !== undefined ? Number(data.status) : 0,
        playerNationId: Number(data.playerNationId || 0),
        nextGeneralId: data.nextGeneralId !== undefined ? Number(data.nextGeneralId) : 1,
        seed: Number(data.seed || 0) >>> 0,
        map,
        nations,
        histories,
        grainPriceHistory,
        logs,
      });

      return { ok: true };
    },
  };

  General.Serialization = Serialization;
})(typeof globalThis !== 'undefined' ? globalThis : window);
