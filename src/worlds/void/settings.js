export const VOID = {
  arena: {
    radius: 16, elevation: -2.6, relief: 0.85, glow: 1.65, pavingSegments: 36,
    pillarCount: 16, pillarHeight: 4.3, pillarWidth: 1.15,
    shortPillars: true, shortPillarHeight: 1.85, shortPillarWidth: 0.76,
    sunMark: '#ff9409', moonMark: '#9c32ff',
  },
  lighting: {
    // Degrees clockwise from the arrival view (-Z), and degrees above the horizon.
    sunAzimuth: 135, sunElevation: 28,
    skyBrightness: 1.28, sunHaloStrength: 1.18, sunHaloSpread: 2.1,
    skyColor: '#e6dfff', groundColor: '#88799d', ambientStrength: 1.58,
  },
  planet: {
    flowSpeed: 0.18, turbulence: 1.25, haze: 0.37, atmosphereThickness: 0.045, rimFog: 0.42,
    violetGlow: 0.75, ringLight: 1.8,
    abyss: '#1c0d30', violet: '#6336a0', vapor: '#aa70d7',
    ringAmber: '#d9903c', ringGold: '#ffe1a0',
  },
  orbit: { shipScale: 1, debrisScale: 1, driftSpeed: 0.17 },
  boss: { chaseSpeed: 1.45, teleportInterval: 8, teleportDuration: 0.85 },
  bloom: { strength: 0.45, radius: 0.6, threshold: 1 },
};
