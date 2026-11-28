// Adjust these values to tune Water. A multiplier of 1 uses the full shader effect.
export const WATER_LIGHTING = {
  daylight: { sun: 1.99, ambient: 2.98 },
  shallows: { sun: 0.85, ambient: 0.72 },
  deep: { sun: 0.1, ambient: 0.18 },
  skyBrightness: 1.3,
  ocean: { brightness: 0.9, reflection: 0.42, foam: 0.35, glare: 0.28 },
  reefGlow: 0.55,
  bloom: { strength: 0.18, radius: 0.7, threshold: 1 },
  // Set enabled to false to preview Water with lighting and bloom alone.
  finish: { enabled: true, saturation: 1.14, vignette: 1, refraction: 1, colorFringe: 1, sunShafts: 0.9 },
};
