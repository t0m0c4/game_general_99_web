(function (root) {
  'use strict';
  const General = (root.General = root.General || {});

  General.kScienceCount = 6;
  General.kMinNations = 2;
  General.kMaxNations = 20;
  General.kStartingYear = 1900;

  General.ScienceTrack = Object.freeze({
    PopulationDensity: 0,
    NaturalGrowth: 1,
    Agriculture: 2,
    Finance: 3,
    ArmyHealth: 4,
    ScienceLevel: 5,
  });

  General.Difficulty = Object.freeze({
    Normal: 0,
    Classic: 1,
    Grandmaster: 2,
  });

  General.AiPersonality = Object.freeze({
    Balanced: 0,
    Agrarian: 1,
    Scientific: 2,
    Militarist: 3,
    Opportunist: 4,
  });

  General.GeneralOrderType = Object.freeze({
    Defend: 0,
    Attack: 1,
    Study: 2,
    Rest: 3,
  });

  General.StudyFocus = Object.freeze({
    Skill: 0,
    Speed: 1,
    Intelligence: 2,
  });

  General.LogCategory = Object.freeze({
    Info: 0,
    Economy: 1,
    Science: 2,
    Battle: 3,
    Victory: 4,
    Warning: 5,
    General: 6,
    Eliminated: 7,
  });

  General.GameStatus = Object.freeze({
    Running: 0,
    PlayerVictory: 1,
    PlayerDefeat: 2,
  });

  General.ChartMetric = Object.freeze({
    Land: 0,
    Population: 1,
    Soldiers: 2,
    Money: 3,
    Science: 4,
    GrainPrice: 5,
  });

  General.clamp = function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  };

  /** Match C++ std::round (half away from zero) for parity */
  General.roundHalfAway = function roundHalfAway(x) {
    return x >= 0 ? Math.floor(x + 0.5) : -Math.floor(-x + 0.5);
  };

  // --- Color Helpers (mirroring QColor) ---
  General.hexToRgb = function hexToRgb(hex) {
    const clean = String(hex || '#2ea0dc').replace('#', '').trim();
    const full = clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean.padEnd(6, '0').slice(0, 6);
    const num = parseInt(full, 16);
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255,
    };
  };

  General.rgbToHex = function rgbToHex(r, g, b) {
    const toHex = (c) => General.clamp(Math.round(c), 0, 255).toString(16).padStart(2, '0');
    return '#' + toHex(r) + toHex(g) + toHex(b);
  };

  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    const s = max === 0 ? 0 : d / max;
    const v = max;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    return { h, s, v };
  }

  function hsvToRgb(h, s, v) {
    const i = Math.floor(h * 6);
    const f = h * 6 - i;
    const p = v * (1 - s);
    const q = v * (1 - f * s);
    const t = v * (1 - (1 - f) * s);
    let r = 0, g = 0, b = 0;
    switch (i % 6) {
      case 0: r = v; g = t; b = p; break;
      case 1: r = q; g = v; b = p; break;
      case 2: r = p; g = v; b = t; break;
      case 3: r = p; g = q; b = v; break;
      case 4: r = t; g = p; b = v; break;
      case 5: r = v; g = p; b = q; break;
    }
    return { r: r * 255, g: g * 255, b: b * 255 };
  }

  General.lighterColor = function lighterColor(hex, factor = 150) {
    if (factor <= 0) return hex;
    const { r, g, b } = General.hexToRgb(hex);
    const hsv = rgbToHsv(r, g, b);
    let v = (hsv.v * factor) / 100.0;
    let s = hsv.s;
    if (v > 1.0) {
      s = Math.max(0, s - (v - 1.0));
      v = 1.0;
    }
    const out = hsvToRgb(hsv.h, s, v);
    return General.rgbToHex(out.r, out.g, out.b);
  };

  General.darkerColor = function darkerColor(hex, factor = 200) {
    if (factor <= 0) return hex;
    const { r, g, b } = General.hexToRgb(hex);
    const hsv = rgbToHsv(r, g, b);
    const v = General.clamp((hsv.v * 100.0) / factor, 0, 1);
    const out = hsvToRgb(hsv.h, hsv.s, v);
    return General.rgbToHex(out.r, out.g, out.b);
  };

  // --- Data Constructors ---
  General.createScienceState = function createScienceState() {
    return {
      points: [0, 0, 0, 0, 0, 0],
      level: [1, 1, 1, 1, 1, 1],
      allocation: [15, 15, 25, 15, 15, 15],
    };
  };

  General.createGeneralOrder = function createGeneralOrder() {
    return {
      type: General.GeneralOrderType.Defend,
      targetNationId: -1,
      assignedSoldiers: 0,
      studyFocus: General.StudyFocus.Skill,
    };
  };

  General.createGeneralUnit = function createGeneralUnit(overrides = {}) {
    return {
      id: 0,
      name: '',
      age: 24,
      skill: 40,
      intelligence: 45,
      speed: 40,
      morale: 90.0,
      battlesWon: 0,
      battlesLost: 0,
      landConquered: 0,
      alive: true,
      order: General.createGeneralOrder(),
      ...overrides,
    };
  };

  General.createPlannedEconomy = function createPlannedEconomy(overrides = {}) {
    return {
      grainToSow: 0,
      grainDeltaMarket: 0,
      recruitSoldiers: 0,
      recruitScientists: 0,
      taxRate: 0.15,
      ...overrides,
    };
  };

  General.createNation = function createNation(overrides = {}) {
    return {
      id: 0,
      name: '',
      color: '#2ea0dc',
      isHuman: false,
      alive: true,
      eliminatedTurn: -1,
      personality: General.AiPersonality.Balanced,
      land: 0,
      money: 12000.0,
      grain: 800,
      grainSownLastTurn: 0,
      citizens: 1600,
      scientists: 40,
      soldiers: 180,
      science: General.createScienceState(),
      generals: [],
      hireMarket: [],
      plan: General.createPlannedEconomy(),
      totalBattlesWon: 0,
      totalBattlesLost: 0,
      starvationYears: 0,
      lastHarvest: 0.0,
      lastTaxIncome: 0.0,
      lastUpkeep: 0.0,
      lastGrainIncome: 0.0,
      nationalMorale: 85.0,
      godInvincible: false,
      ...overrides,
    };
  };

  General.createGameConfig = function createGameConfig(overrides = {}) {
    return {
      playerNationName: 'Republic',
      playerColor: '#2ea0dc',
      nationCount: 8,
      difficulty: General.Difficulty.Classic,
      mapWidth: 44,
      mapHeight: 28,
      seed: 0,
      ...overrides,
    };
  };

  General.nationTotalPopulation = function nationTotalPopulation(n) {
    return n.citizens + n.scientists + n.soldiers;
  };

  General.nationAliveGeneralCount = function nationAliveGeneralCount(n) {
    let c = 0;
    for (let i = 0; i < n.generals.length; i++) {
      if (n.generals[i].alive) c++;
    }
    return c;
  };

  General.nationTotalScienceLevel = function nationTotalScienceLevel(n) {
    let sum = 0;
    for (let i = 0; i < n.science.level.length; i++) sum += n.science.level[i];
    return sum;
  };

  General.nationTotalScore = function nationTotalScore(n) {
    if (!n.alive) return 0;
    return Math.trunc(
      n.land * 18.0 +
      General.nationTotalPopulation(n) * 0.25 +
      n.soldiers * 2.5 +
      General.nationTotalScienceLevel(n) * 140.0 +
      Math.max(0.0, n.money) * 0.03 +
      General.nationAliveGeneralCount(n) * 180.0
    );
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
