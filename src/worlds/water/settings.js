// Adjust these values to tune Water. A multiplier of 1 uses the full shader effect.
export const WATER = {
  audio: {
    underwaterFx: {
      lowpass: { frequency: 600 },
      reverb: { duration: 1.5, decay: 1.2, mix: 0.8 },
    },
    // Gap between heartbeat repeats in milliseconds, by presented clue count.
    nervousLevel: {
      1: 850,
      2: 350,
      3: 100,
    },
  },
  lighting: {
    direction: [-0.38, 0.58, -0.72],
    sunColor: '#fff1d6',
    ambientSky: '#d6efff',
    ambientGround: '#f3dfb6',
    daylight: { sun: 1.99, ambient: 2.98, density: 0.0011 },
    shallows: { sun: 0.85, ambient: 0.72, fog: '#1790c8', density: 0.02 },
    deep: { sun: 0.1, ambient: 0.18, fog: '#05204d', density: 0.03 },
    skyBrightness: 1.3,
    motes: { count: 1400, box: 90 },
    lightShafts: { spacing: 13, cellsPerSide: 5, length: 46, width: 3.2, strength: 0.3 },
    ocean: {
      shallow: '#7beadf', mid: '#28b3dc', deep: '#1c63b5',
      brightness: 0.9, reflection: 0.30, foam: 0.30, glare: 0.22,
    },
    reefGlow: 0.55,
    bloom: { strength: 0.18, radius: 0.7, threshold: 1 },
    // Set enabled to false to preview Water with lighting and bloom alone.
    finish: { enabled: true, saturation: 1.14, vignette: 1, refraction: 1, colorFringe: 1, sunShafts: 0.9 },
  },
  sky: {
    zenith: '#0b56cf',
    middle: '#2f93f2',
    horizon: '#bfe6fb',
  },
  terrain: {
    palette: {
      wetSand: '#dcbe9e',
      sand: '#f4ddc2',
      grass: '#79c76a',
      meadow: '#4fa85c',
      rock: '#9a8f86',
      seabed: '#efe2bd',
      abyss: '#3f6f94',
    },
    paint: { base: '#f4efe6', fleck: '#c9b89c', repeat: 150, seed: 7 },
  },
  coast: {
    glow: 0.4,
    palette: {
      wood: '#8a6442',
      darkWood: '#5d4330',
      bamboo: '#d9b872',
      thatch: '#c9a35a',
      cream: '#fff4dc',
      coral: '#ff6f61',
      fabrics: ['#dd6151', '#168c9e', '#dc9e34', '#b75e94', '#409767'],
      festoonLights: ['#ffd66b', '#ff8fd0', '#7afcff'],
    },
  },
  shore: {
    faucetFillMs: 1600,
    clam: { waitSeconds: 6, yawnSeconds: 1.8 },
    palette: {
      blue: 0x3880a2,
      brass: 0xdca747,
      red: 0xbb413b,
      ivory: 0xf2e4cb,
      dark: 0x203541,
      peach: 0xe5a17b,
      glassesTrim: 0xe5b95e,
      glassesReflection: 0x8ddadd,
      glassesEmission: 0x214557,
    },
  },
  flora: {
    seed: 2024,
    palms: 150,
    grass: { count: 7000, hue: [0.24, 0.34], saturation: [0.5, 0.7], lightness: [0.36, 0.5] },
    lumenBlooms: { perColor: 110, stem: '#a3f8f5', colors: ['#aff8fd', '#ffd66b', '#a1f0ff'], glow: 2.4 },
    rocks: { shoreline: 110, inland: 60, underwater: 120, color: '#b8b8a0' },
  },
  reef: {
    seed: 909,
    coralColors: ['#f6b8b8', '#f9e5e5', '#ffd166', '#b085ff', '#5ee6d0', '#ff7ad9', '#a6fb4f'],
    corals: {
      branch: { count: 260, size: [1.2, 3] },
      tube: { count: 200, size: [0.9, 2.2] },
      brain: { count: 150, size: [0.8, 2.6] },
      table: { count: 130, size: [1, 2.4] },
      fan: { count: 220, size: [1, 2.6] },
    },
    kelp: { color: '#9fd97a', hue: [0.2, 0.36], saturation: 0.6, lightness: [0.5, 0.68] },
    anemones: { perColor: 70, size: [0.9, 2], colors: ['#7afcff', '#aff8fd', '#c4ff7a'], glow: 2.2 },
    hollowCrystals: ['#7afeff', '#b79bff', '#aff8fd'],
  },
  wildlife: {
    seed: 4242,
    jellyfish: {
      // Spawn attempts in the hollow, outer reef, and around the witness.
      hollowCount: 16, outerCount: 10, witnessCount: 8,
      colors: ['#9fd8ff', '#aff9fe', '#b6a1ff', '#8dffe0'],
      size: [0.7, 1.7], opacity: 0.72, bellGlow: 1.5, trailGlow: 2.4,
    },
    fishPerSchool: 34,
    gulls: 9,
    witness: { tint: 0xefadff, heartColor: 0xffa0c9, heartEmission: 0xfa578b, heartGlow: 0.38 },
  },
};
