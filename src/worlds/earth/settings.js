// Distances are in world units. Outer scenery positions use fractions of the walk radius.
export const EARTH = {
  bloom: { strength: 0.22, radius: 0.75, threshold: 0.97 },
  seed: 44173,
  bobStart: { x: -2.5, z: -11.4 },
  terrain: { radius: 56, apron: 36, segments: 160, clearing: 8, relief: 4.2, wavelength: 22 },
  light: {
    sun: 2.4, sunColor: 0xffdec0, direction: [-4, 6, 3], ambient: 1.9,
    skyColor: 0xe0e9ff, bounceColor: 0xc78c81, fogColor: 0xe4aab5,
    haze: 0.016, sandstoneKey: [-.55,.7,-.46], sandstoneBrightness: 1, skyBrightness: 0.75,
  },
  rocks: {
    mesas: 26, hoodoos: 21, widths: [2, 5], heights: [3.5, 10], skyline: 22,
    // [x, z, half-span, height, yaw]
    arches: [[-.09,-.29,5.9,5.6,-.23],[.52,-.65,4,7.8,.64],[-.66,.43,6,4.7,1.1]],
    chips: 240,
  },
  gems: {
    skyLandmarks: [[3.6,4.9,-11,1.85],[6.4,6.4,-16,1.27],[-7,4.2,-10,.84]],
    groundLandmarks: [[-5.9,-2.6,2.3],[6.3,-5.1,3.3]],
    skyCount: 36, altitude: [5, 13], skySize: [.7, 2.2],
    groundClusters: 9, shards: 5, groundSize: [.8, 2.1],
    // Travel in world units, angular speeds in radians per second.
    bob: .95, bobSpeed: .78, drift: .65, driftSpeed: .32, spin: .13,
  },
  caravan: { // [centre X, centre Z, herd size, heading] in fractions of the walk radius.
    packs: [[-.50,-.20,5,.65],[.58,-.32,3,1.3],[-.38,.62,4,-.7],[.54,.56,3,.2]],
    routeRadius: 5, walkSpeed: .68, strideAngle: .33, strideRate: 3.2, scale: [1, 1.25],
    idleSpeed: .82, headDip: .55, headTurn: .36 },
  kites: {
    // Thermal centres are fractions of the walk radius. Heights are above local ground.
    thermals: [[-.30,-.28],[.44,.22]], perThermal: 3, orbit: [5,9], altitude: [6,9],
    turnSpeed: [.18,.28], wingspan: [1.4,1.9], flapSpeed: 8, flapAngle: .46,
  },
  tumbleweed: {
    // Z bands in fractions of the terrain radius. The first crosses just ahead of spawn.
    lanes: [[.018,.055],[-.78,-.38],[-.35,-.13],[.25,.78]],
    nearStartX: -8, firstNearDelay: [1,4], firstOuterDelay: [4,22],
    pause: [24,55], size: [.64,.102], speed: [2.8,4.2], color: 0x875735 },
  dust: { count: 96, reach: 13, height: 6 },
};
