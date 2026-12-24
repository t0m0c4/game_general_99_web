(function (root) {
  'use strict';
  const General = (root.General = root.General || {});

  const FIRST_NAMES = [
    'Alexander', 'Marcus', 'Viktor', 'Elena', 'Heinrich', 'Dmitry',
    'Arthur', 'Sofia', 'Julian', 'Ivan', 'Claire', 'Taro',
    'Karim', 'Lukas', 'Nadia', 'Stefan', 'Henrik', 'Mateo',
    'Oleg', 'Anton', 'Mikhail', 'Friedrich', 'Konrad', 'Tomas',
  ];

  const LAST_NAMES = [
    'Suvorov', 'Vance', 'Keller', 'Volkov', 'Moreau', 'Sato',
    'Mercer', 'Lindholm', 'Novak', 'Petrov', 'Albrecht', 'Romero',
    'Haldane', 'Orlov', 'Kovacs', 'Bauer', 'Takahashi', 'Valdez',
    'Morozov', 'Lang', 'Korsakov', 'Richter', 'Sokolov', 'Bramwell',
  ];

  const GameData = {
    countryNames() {
      return [
        'Russia', 'Germany', 'France', 'Britain', 'Japan',
        'China', 'USA', 'Italy', 'Spain', 'Poland',
        'Sweden', 'Austria', 'Turkey', 'India', 'Brazil',
        'Egypt', 'Greece', 'Persia', 'Canada', 'Korea',
      ];
    },

    countryColors() {
      return [
        '#2e9ee0', // cerulean blue
        '#db4c4c', // crimson
        '#48bb78', // emerald
        '#e8a838', // amber gold
        '#9c66e0', // royal violet
        '#eb723e', // terracotta
        '#38c4c4', // teal
        '#e060a8', // rose
        '#96c23e', // olive lime
        '#7086e8', // indigo
        '#cc925c', // bronze
        '#8ab2cc', // steel blue
        '#ba4468', // wine
        '#449470', // pine
        '#d4c648', // ochre
        '#7860a8', // plum
        '#cc6868', // salmon
        '#5298b8', // fjord
        '#a8a87c', // khaki
        '#6acca4', // mint
      ];
    },

    randomGeneralName(rng) {
      const f = FIRST_NAMES[rng.int(0, FIRST_NAMES.length - 1)];
      const l = LAST_NAMES[rng.int(0, LAST_NAMES.length - 1)];
      return f + ' ' + l;
    },

    scienceTrackName(track) {
      switch (track) {
        case General.ScienceTrack.PopulationDensity: return 'Population Density';
        case General.ScienceTrack.NaturalGrowth:     return 'Natural Growth';
        case General.ScienceTrack.Agriculture:       return 'Agriculture';
        case General.ScienceTrack.Finance:           return 'Finance';
        case General.ScienceTrack.ArmyHealth:        return 'Army Health';
        case General.ScienceTrack.ScienceLevel:      return 'Scientific Level';
        default: return '';
      }
    },

    scienceTrackDescription(track) {
      switch (track) {
        case General.ScienceTrack.PopulationDensity: return 'Raises maximum citizens your territory can hold.';
        case General.ScienceTrack.NaturalGrowth:     return 'Increases yearly population birth rate.';
        case General.ScienceTrack.Agriculture:       return 'Boosts max grain sown and harvest yield.';
        case General.ScienceTrack.Finance:           return 'Improves tax revenue and lowers upkeep.';
        case General.ScienceTrack.ArmyHealth:        return 'Reduces battle losses and boosts combat stamina.';
        case General.ScienceTrack.ScienceLevel:      return 'Multiplies all research output across tracks.';
        default: return '';
      }
    },

    personalityName(p) {
      switch (p) {
        case General.AiPersonality.Balanced:    return 'Balanced';
        case General.AiPersonality.Agrarian:    return 'Agrarian';
        case General.AiPersonality.Scientific:  return 'Scientific';
        case General.AiPersonality.Militarist:  return 'Militarist';
        case General.AiPersonality.Opportunist: return 'Opportunist';
        default: return 'Balanced';
      }
    },

    difficultyName(d) {
      switch (d) {
        case General.Difficulty.Normal:      return 'Normal';
        case General.Difficulty.Classic:     return 'Classic Tough';
        case General.Difficulty.Grandmaster: return 'Grandmaster';
        default: return 'Classic Tough';
      }
    },

    generateCandidate(id, rng, turn, elite = false) {
      const ageMin = elite ? 24 : 19;
      const ageMax = elite ? 42 : 48;
      const eraBonus = Math.min(18, Math.floor(turn / 3));
      const baseMin = (elite ? 48 : 26) + Math.floor(eraBonus / 2);
      const baseMax = (elite ? 74 : 58) + eraBonus;

      return General.createGeneralUnit({
        id,
        name: GameData.randomGeneralName(rng),
        age: rng.int(ageMin, ageMax),
        skill: General.clamp(rng.int(baseMin, baseMax), 10, 95),
        intelligence: General.clamp(rng.int(baseMin, baseMax), 10, 95),
        speed: General.clamp(rng.int(baseMin, baseMax), 10, 95),
        morale: elite ? 95.0 : 88.0,
        alive: true,
      });
    },

    generalHireCost(g) {
      const statScore = g.skill * 1.15 + g.speed * 1.05 + g.intelligence * 0.95;
      const youthFactor = General.clamp(1.38 - (g.age - 18) * 0.015, 0.72, 1.38);
      const raw = statScore * statScore * 0.19 * youthFactor + 600.0;
      return General.roundHalfAway(raw / 50.0) * 50;
    },

    generalStudyCost(g) {
      return 350 + (g.skill + g.speed + g.intelligence) * 3;
    },
  };

  General.GameData = GameData;
})(typeof globalThis !== 'undefined' ? globalThis : window);
