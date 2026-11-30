export const VOID = {
  music: { nonCombatGain: 1, combatGain: 0.6 },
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
  combatCamera: { distance: 9.2, pitch: 0.30 },
  sword: { arcDegrees: 180, minionReach: 2.25, bossReachFromBody: 1.95, bossDamage: 10 },
  finisher: {
    intro: 0.82, roar: 0.55, solarCharge: 0.88, lift: 0.30,
    flightDuration: 3.2, flightBezier: [0.86, 0.21, 1, 0.52],
    hitStop: 0.16, inkFrameFraction: 0.34, collapse: 0.84, settle: 0.96, sunHeight: 7.4, leapHeight: 4.6,
    launchDistance: 11.8, arenaInset: 1.35,
    shockwaveRadius: 8.6,
    effects: { particles: 720, streaks: 210, pillarHeight: 14 },
    flightShake: { pitch: 0.073, yaw: 0.045, roll: 0.06, translation: 0.62, frequency: 9 },
    impactShake: { pitch: 0.16, yaw: 0.11, roll: 0.13, translation: 1.38, seconds: 0.66, frequency: 12 },
    reducedCharge: 0.42, reducedSwing: 0.27,
  },
  minions: {
    spawnPositions: [[0, 1.75], [-2.8, 1], [2.8, 1], [-4, -1.5], [4, -1.5], [-2.4, -3.8], [2.4, -3.8], [0, -2.2]],
    hitsToDefeat: 3, contactRadius: 0.58,
    formationRadius: 3.3, soloFormationRadius: 2.25, formationTime: 0.90, formationTurn: 0.85,
    telegraph: 0.47, chargeDuration: 0.51, overshoot: 1.1, recovery: 0.58,
    knockback: 2.3, impactCooldown: 0.22,
    impact: { color: 0xde9bff, size: 1.05, pitch: 0.030, yaw: 0.032, seconds: 0.20, frequency: 13 },
    patterns: [
      { order: 'surround', stagger: 0 },
      { order: 'pincer', stagger: 0.14 },
      { order: 'sweep', stagger: 0.08 },
    ],
  },
  boss: {
    maxHealth: 300, finisherHealth: 10,
    attackOrder: ['bounce', 'burst', 'tongue'],
    scale: 4.68, // 2.4 times the previous Void scale of 1.95.
    bodyRadius: 0.49,
    approachDuration: 0.76, chaseSpeed: 2.75, chaseAcceleration: 21,
    recoverySpeedFactor: 0.35, knockback: 5,
    teleportInterval: 6.2, teleportDuration: 0.24,
    attacks: {
      bounce: {
        windup: 0.49, duration: 0.75, recovery: 0.50,
        landingTime: 0.34, jumpHeight: 1.55, landingGap: 0.65, waveRadius: 5.6, waveWidth: 0.78,
        impact: { color: 0xc487ff, size: 1.65, pitch: 0.088, yaw: 0.028, seconds: 0.48, frequency: 8 },
      },
      burst: {
        windup: 0.45, duration: 0.69, recovery: 0.44,
        launchSpeed: 8.5, acceleration: 27, radius: 0.42, followThrough: 0.25,
        impact: { color: 0xe4baff, size: 1.15, pitch: 0.032, yaw: 0.025, seconds: 0.28, frequency: 12 },
      },
      tongue: {
        windup: 0.46, duration: 0.53, recovery: 0.47,
        reach: 4.8, drop: 1.55, extension: 0.11, retraction: 0.14,
        impact: { color: 0xffa2c7, size: 0.85, pitch: 0.016, yaw: 0.03, seconds: 0.22, frequency: 10 },
      },
    },
    ultimate: {
      firstDelay: 9.5, interval: 16.5, focusDuration: 0.78, focusIn: 0.23, focusOut: 0.28,
      warning: 0.70, jumpCount: 5, jumpSpacing: 0.78, jumpDuration: 0.32, jumpHeight: 0.85,
      waveSpeed: 14.6, waveRadius: 15.2, waveWidth: 0.86,
      jumpClearance: 0.32, recovery: 0.35, knockback: 3.6, backgroundDim: 0.72,
      impact: { color: 0xefbaff, size: 1.8, pitch: 0.062, yaw: 0.042, seconds: 0.33, frequency: 9 },
    },
  },
  bloom: { strength: 0.45, radius: 0.6, threshold: 1 },
};

// Use the complementary angle so a 180-degree swing includes both sides exactly.
export const SWORD_ARC_COSINE = Math.sin((180 - VOID.sword.arcDegrees) * Math.PI / 360) - Number.EPSILON;
