(function (root) {
  'use strict';
  const General = (root.General = root.General || {});

  // Okabe-Ito + Paul Tol colorblind-safe high-contrast palette (20 entries)
  const COLORBLIND_PALETTE = [
    '#0072B2', // strong blue
    '#E69F00', // amber orange
    '#56B4E9', // sky blue
    '#D55E00', // vermilion
    '#009E73', // bluish green
    '#CC79A7', // reddish purple
    '#F0E442', // bright yellow
    '#332288', // indigo
    '#88CCEE', // cyan
    '#DDCC77', // sand
    '#AA4499', // purple
    '#44AA99', // teal
    '#882255', // wine
    '#117733', // deep forest
    '#999933', // olive gold
    '#6699CC', // steel blue
    '#EE8866', // peach orange
    '#4477AA', // cobalt
    '#BB5566', // muted rose
    '#66CCEE', // ice cyan
  ];

  // Dark-to-mid grayscale tones for Black & White dark monochrome mode (easy on the eyes, no glare)
  const BW_TONES = [
    '#525252',
    '#242424',
    '#707070',
    '#343434',
    '#858585',
    '#2c2c2c',
    '#626262',
    '#3e3e3e',
    '#7a7a7a',
    '#202020',
    '#5a5a5a',
    '#464646',
    '#6c6c6c',
    '#303030',
    '#808080',
    '#282828',
    '#4e4e4e',
    '#686868',
    '#3a3a3a',
    '#747474',
  ];

  // Cartographic pattern types for monochrome & colorblind distinction
  const PATTERN_TYPES = [
    'solid',
    'diag-right',
    'dots',
    'diag-left',
    'horiz',
    'cross',
    'vert',
    'grid',
  ];

  // Line dash styles for charts in colorblind & black-and-white modes
  const LINE_DASHES = [
    [],
    [8, 4],
    [3, 3],
    [10, 4, 2, 4],
    [14, 4],
    [5, 3, 2, 3, 2, 3],
    [2, 4],
    [10, 3, 10, 3, 2, 3],
  ];

  const patternCache = new Map();

  function buildCanvasPattern(ctx, fillHex, patternType, isBw) {
    const key = `${fillHex}|${patternType}|${isBw ? 1 : 0}`;
    if (patternCache.has(key)) return patternCache.get(key);

    const size = 10;
    const tile = document.createElement('canvas');
    tile.width = size;
    tile.height = size;
    const tctx = tile.getContext('2d');

    tctx.fillStyle = fillHex;
    tctx.fillRect(0, 0, size, size);

    if (patternType !== 'solid') {
      const rgb = General.hexToRgb(fillHex);
      const lum = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
      const stroke = isBw
        ? lum > 0.55
          ? 'rgba(0, 0, 0, 0.55)'
          : 'rgba(255, 255, 255, 0.55)'
        : lum > 0.62
          ? 'rgba(0, 0, 0, 0.28)'
          : 'rgba(255, 255, 255, 0.32)';

      tctx.strokeStyle = stroke;
      tctx.fillStyle = stroke;
      tctx.lineWidth = isBw ? 1.4 : 1.25;

      switch (patternType) {
        case 'diag-right':
          tctx.beginPath();
          tctx.moveTo(-2, size + 2);
          tctx.lineTo(size + 2, -2);
          tctx.moveTo(-2, 2);
          tctx.lineTo(2, -2);
          tctx.moveTo(size - 2, size + 2);
          tctx.lineTo(size + 2, size - 2);
          tctx.stroke();
          break;
        case 'diag-left':
          tctx.beginPath();
          tctx.moveTo(-2, -2);
          tctx.lineTo(size + 2, size + 2);
          tctx.moveTo(size - 2, -2);
          tctx.lineTo(size + 2, 2);
          tctx.moveTo(-2, size - 2);
          tctx.lineTo(2, size + 2);
          tctx.stroke();
          break;
        case 'dots':
          tctx.beginPath();
          tctx.arc(2.5, 2.5, 1.3, 0, Math.PI * 2);
          tctx.arc(7.5, 7.5, 1.3, 0, Math.PI * 2);
          tctx.fill();
          break;
        case 'horiz':
          tctx.beginPath();
          tctx.moveTo(0, 2.5);
          tctx.lineTo(size, 2.5);
          tctx.moveTo(0, 7.5);
          tctx.lineTo(size, 7.5);
          tctx.stroke();
          break;
        case 'vert':
          tctx.beginPath();
          tctx.moveTo(2.5, 0);
          tctx.lineTo(2.5, size);
          tctx.moveTo(7.5, 0);
          tctx.lineTo(7.5, size);
          tctx.stroke();
          break;
        case 'cross':
          tctx.beginPath();
          tctx.moveTo(0, size);
          tctx.lineTo(size, 0);
          tctx.moveTo(0, 0);
          tctx.lineTo(size, size);
          tctx.stroke();
          break;
        case 'grid':
          tctx.beginPath();
          tctx.moveTo(0, 5);
          tctx.lineTo(size, 5);
          tctx.moveTo(5, 0);
          tctx.lineTo(5, size);
          tctx.stroke();
          break;
      }
    }

    const pat = ctx.createPattern(tile, 'repeat');
    if (patternCache.size > 400) patternCache.clear();
    patternCache.set(key, pat);
    return pat;
  }

  const ThemeHelper = {
    VALID_THEMES: ['dark', 'light', 'colorblind', 'bw'],

    label(mode) {
      switch (mode) {
        case 'light': return 'Light';
        case 'colorblind': return 'Colorblind-Safe';
        case 'bw': return 'Black & White';
        default: return 'Dark';
      }
    },

    displayNationColor(nation, mode) {
      if (mode === 'colorblind') {
        return COLORBLIND_PALETTE[nation.id % COLORBLIND_PALETTE.length];
      }
      if (mode === 'bw') {
        return BW_TONES[nation.id % BW_TONES.length];
      }
      return nation.color;
    },

    inspectorTitleColor(nation, mode) {
      if (mode === 'bw') return '#ffffff';
      const base = ThemeHelper.displayNationColor(nation, mode);
      if (mode === 'light') return General.darkerColor(base, 118);
      return General.lighterColor(base, 125);
    },

    nationPatternType(nationId, mode) {
      if (mode === 'bw') {
        return PATTERN_TYPES[nationId % PATTERN_TYPES.length];
      }
      if (mode === 'colorblind') {
        // Use subtle pattern cycling after first 7 core Okabe-Ito hues (and on all for extra clarity)
        return nationId < 7 ? (nationId === 0 ? 'solid' : PATTERN_TYPES[nationId % 4 === 0 ? 0 : (nationId % PATTERN_TYPES.length)]) : PATTERN_TYPES[(nationId + 1) % PATTERN_TYPES.length];
      }
      return 'solid';
    },

    mapFillStyle(ctx, nation, mode, variant = 'base') {
      const baseHex = ThemeHelper.displayNationColor(nation, mode);
      let hex = baseHex;
      if (mode === 'bw') {
        if (variant === 'hover') hex = General.lighterColor(baseHex, 132);
        else if (variant === 'selected') hex = General.lighterColor(baseHex, 118);
      } else {
        if (variant === 'dark') hex = General.darkerColor(baseHex, 108);
        else if (variant === 'hover') hex = General.lighterColor(baseHex, 118);
        else if (variant === 'hover-dark') hex = General.lighterColor(General.darkerColor(baseHex, 108), 118);
        else if (variant === 'selected') hex = General.lighterColor(baseHex, 108);
        else if (variant === 'selected-dark') hex = General.lighterColor(General.darkerColor(baseHex, 108), 108);
      }

      if (mode === 'bw' || mode === 'colorblind') {
        const patType = ThemeHelper.nationPatternType(nation.id, mode);
        if (patType !== 'solid') {
          return buildCanvasPattern(ctx, hex, patType, mode === 'bw');
        }
      }
      return hex;
    },

    chartSeriesColor(nation, mode) {
      if (mode === 'bw') {
        return nation.isHuman ? '#ffffff' : (nation.id % 2 === 0 ? '#d2d2d2' : '#969696');
      }
      return ThemeHelper.displayNationColor(nation, mode);
    },

    chartLineDash(nation, mode) {
      if (mode === 'bw' || mode === 'colorblind') {
        return nation.isHuman ? [] : LINE_DASHES[nation.id % LINE_DASHES.length];
      }
      return [];
    },

    mapColors(mode) {
      if (mode === 'bw') {
        return {
          ocean: '#000000',
          grid: 'rgba(255, 255, 255, 0.08)',
          border: '#c8c8c8',
          selection: '#ffffff',
          selectionHalo: '#000000',
          arrowPlanned: '#ffffff',
          arrowWon: '#e4e4e4',
          arrowLost: '#8a8a8a',
          arrowHalo: '#000000',
          legendText: '#c4c4c4',
        };
      }
      if (mode === 'colorblind') {
        return {
          ocean: '#101826',
          grid: 'rgba(255, 255, 255, 0.05)',
          border: '#080c12',
          selection: '#ffffff',
          selectionHalo: '#000000',
          arrowPlanned: 'rgba(240, 228, 66, 0.96)', // bright yellow
          arrowWon: 'rgba(86, 180, 233, 0.90)',     // sky blue (avoids red/green)
          arrowLost: 'rgba(213, 94, 0, 0.78)',      // vermilion
          arrowHalo: 'rgba(0, 0, 0, 0.65)',
          legendText: '#c0d2eb',
        };
      }
      if (mode === 'light') {
        return {
          ocean: '#b2cee8',
          grid: 'rgba(20, 45, 80, 0.065)',
          border: '#2a3648',
          selection: '#fff5b4',
          selectionHalo: null,
          arrowPlanned: 'rgba(255, 226, 86, 0.95)',
          arrowWon: 'rgba(255, 110, 90, 0.78)',
          arrowLost: 'rgba(110, 125, 145, 0.65)',
          arrowHalo: null,
          legendText: '#2a3a52',
        };
      }
      return {
        ocean: '#121c2c',
        grid: 'rgba(255, 255, 255, 0.04)',
        border: '#0c1018',
        selection: '#fff5b4',
        selectionHalo: null,
        arrowPlanned: 'rgba(255, 226, 86, 0.92)',
        arrowWon: 'rgba(255, 110, 90, 0.72)',
        arrowLost: 'rgba(210, 220, 235, 0.52)',
        arrowHalo: null,
        legendText: '#a0b4d2',
      };
    },

    chartColors(mode) {
      if (mode === 'bw') {
        return {
          bg: '#050505',
          grid: '#2b2b2b',
          border: '#777777',
          text: '#e6e6e6',
          playerLabel: '#ffffff',
          grainLine: '#ffffff',
          crosshair: 'rgba(255, 255, 255, 0.65)',
        };
      }
      if (mode === 'colorblind') {
        return {
          bg: '#0e131c',
          grid: '#263144',
          border: '#445775',
          text: '#d4dfee',
          playerLabel: '#f0e442',
          grainLine: '#e69f00',
          crosshair: 'rgba(255, 255, 255, 0.55)',
        };
      }
      if (mode === 'light') {
        return {
          bg: '#ffffff',
          grid: '#dce2eb',
          border: '#bec8d8',
          text: '#2c384a',
          playerLabel: '#152236',
          grainLine: '#d69718',
          crosshair: 'rgba(20, 40, 80, 0.4)',
        };
      }
      return {
        bg: '#10151e',
        grid: '#263042',
        border: '#34425b',
        text: '#c4d1e4',
        playerLabel: '#ffe076',
        grainLine: '#eeba3e',
        crosshair: 'rgba(255, 255, 255, 0.45)',
      };
    },
  };

  General.ThemeHelper = ThemeHelper;
})(typeof globalThis !== 'undefined' ? globalThis : window);
