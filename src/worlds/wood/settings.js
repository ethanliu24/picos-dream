import { createRandom } from '../../shared/helpers/random.js';

// Distances are in world units. Grove coordinates are fractions of the walk radius.
export const WOOD = {
  bloom: { strength: 0.12, radius: 0.78, threshold: 0.94 },
  radius: 60,
  apron: 18,
  seed: 41837,
  light: {
    fogColor: 0x52867c, fogDensity: .061,
    sky: 0xcde9ef, bounce: 0x8a8464, ambient: 1.16,
    sun: 0xffddac, sunlight: 2.27, direction: [-5, 9, 4],
    hollow: 0xffad68, hollowIntensity: 1.55, hollowReach: 3,
  },
  groves: [
    [-.78,-.77], [-.18,-.83], [.56,-.78], [.86,-.32],
    [-.81,-.23], [-.38,-.32], [.32,-.32], [.54,.15],
    [-.83,.33], [-.16,.17], [.19,.46], [.85,.73],
    [-.71,.81], [-.21,.83], [.40,.86],
  ],
  // A winding trail runs from the arrival path to a loop through the outer glades.
  trail: { loopRadius: .78, width: 1.55, strength: .76 },
  woodland: { floorBedSpacing: 5.4, treeSpacing: 8, treeHeight: [6.4, 11], gladeRadius: 5, mushroomsPerGrove: 12 },
  mist: { width: 22, height: 4.1, opacity: .49, speed: .064, banksPerGrove: 2,
    colors: [0x91c8be, 0xb6b4dc, 0xa4d4cf] },
  habitats: { spacing: 17, separation: 12, margin: 6, clearing: 12 },
  particles: { count: 145, reach: 13, height: 4.8, speed: 1.4 },
  // Ring travel times in seconds. A lower exponent speeds up the early ramp.
  kindling: { startApproachSeconds: 1.15, endApproachSeconds: 0.58, rampExponent: 0.55, plateauProgress: 0.60 },
  butterflies: { perGrove: 2, pace: .78, flutterSpeed: 1.05, flapSpeed: 20 },
  roaming: { margin: 1.5, clearing: 7 },
  wildlifeViewDistance: 42,
  // Herd density is one group per N groves. Pace is measured in world units per second.
  mammals: {
    deer:      { every: 6, offset: 0, group: 2, size: 1.05, pace: 1.25, stride: 5, coat: 0xbd8a5a },
    fox:       { every: 5, offset: 1, group: 1, size: .85, pace: 1.65, stride: 9, coat: 0xd36b3a },
    capybara:  { every: 6, offset: 2, group: 3, size: .92, pace: .73, stride: 6, coat: 0xa37a54 },
    orangutan: { every: 7, offset: 3, group: 1, size: 1.10, pace: .82, stride: 4, coat: 0xa54e30 },
    raccoon:   { every: 5, offset: 4, group: 2, size: .82, pace: 1.10, stride: 8, coat: 0x948a88 },
  },
  hares: { perGrove: 3, groves: [0, 2, 4, 5, 7, 9, 10, 12, 13, 14], scale: [.78, 1.2], hopDistance: 1.25, hopHeight: .29,
    cycleSeconds: 2.05, glow: .8, fur: 0xae856f, marking: 0xffc7a0 },
  songbirds: { perGrove: 3, groves: [0, 2, 5, 8, 9, 11, 14], scale: [.28,.40], pace: 2.5,
    altitude: [1.7,3.5], flapSpeed: 16, flapAngle: .84, glow: .38,
    feather: 0x317777, marking: 0xffc587 },
  owls: { perGrove: 2, groves: [1, 3, 5, 6, 8, 11, 13], scale: [.53, .76], pace: 1.9, altitude: [2.8, 4.5],
    flapSpeed: 8.4, flapAngle: .58, glow: 1.3, feather: 0x796e8c, marking: 0xb6f9cf },
};

export function groveCentres() {
  const centres = WOOD.groves.map(([u, v]) => [u * WOOD.radius, v * WOOD.radius]);
  const { spacing, separation, margin, clearing } = WOOD.habitats;
  const edge = Math.max(0, WOOD.radius - margin);
  const cells = Math.ceil(2 * edge / Math.max(1, spacing));
  const random = createRandom(WOOD.seed + 107);
  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      const x = ((col + random(.1,.9)) / cells * 2 - 1) * edge;
      const z = ((row + random(.1,.9)) / cells * 2 - 1) * edge;
      if (Math.hypot(x,z) < clearing || centres.some(([gx,gz]) => Math.hypot(x-gx,z-gz) < separation)) continue;
      centres.push([x,z]);
    }
  }
  return centres;
}

// A rounded-square loop reaches the corners; the southern spur meets the arrival path.
export function trailDistance(x, z) {
  const radius = WOOD.radius * WOOD.trail.loopRadius;
  const ring = (x**4 + z**4)**.25;
  const loop = Math.abs(ring - radius - 2.2*Math.sin(Math.atan2(x,z)*5));
  const spur = Math.hypot(x - 2*Math.sin(z*.17), Math.max(0, 6-z, z-radius));
  return Math.min(loop, spur);
}
