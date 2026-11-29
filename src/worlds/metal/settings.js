// World units. The central forge court stays level as the outer chamber changes.
export const CAVE = {
  bloom: { strength: 0.22, radius: 0.78, threshold: 0.94 },
  arrival: { x: 0, z: 10 },
  audioFx: {
    reverb: { duration: 3.8, decay: 2.15, mix: 0.48 },
    delay: { time: 0.34, feedback: 0.51, mix: 0.29 },
  },
  radius: 52, vaultHeight: 20, relief: 4.8, seed: 19231,
  slate: 0x566371, seam: 0xb6c6d0,
  gems: {
    emerald: [0x21896d, 0x6dcfa3], ruby: [0x882b50, 0xe56182],
    diamond: [0x92bacb, 0xe5f6ff], lapis: [0x334f9d, 0x658ce4],
    topaz: [0xd77c20, 0xffce5b], amethyst: [0x8032b5, 0xd485ff],
    roseQuartz: [0xd75c98, 0xffbed4], aquamarine: [0x119db4, 0x75f5e6],
    fireOpal: [0xc64124, 0xff9859],
  },
  // Facing the arrival ring. Height matches the pipe-wall masonry; yaw is in radians.
  statue: { x: 0, z: 24, yOffset: 0, height: 20, yaw: Math.PI, gold: 0xffc052, emission: 1.02, spillRadius: 5 },
  pipeFlow: { color: 0xffc44c, emission: 1.8, pulse: 0.18 },
  groundWater: { streamWidth: 0.57, flowSpeed: 0.85, wetSheen: 0.85, basinReflection: 0.63 },
  ponds: {
    waterLevel: -0.08, depth: 0.32, baseRadius: 3.4, radiusPerUnitFromSpawn: 0.10,
    // First pond receives the waterfall. Coordinates and rotations are in world units and radians.
    sites: [
      { x: -15, z: 7, yaw: -0.3 }, { x: 20, z: 19, yaw: 0.7 },
      { x: 16, z: -22, yaw: -0.7 }, { x: -23, z: -24, yaw: 0.25 },
    ],
  },
  gemEmission: 0.78, // Zero extinguishes both crystal faces and their light on the floor.
  gardens: { patches: 46, mushroomsPerPatch: 8 },
  sway: { strength: 0.012, speed: 0.82 }, // UV displacement; zero strength disables the pass.
  fog: { color: 0x526172, density: 0.102 },
  mist: { color: 0xabc2cd, opacity: 0.47, speed: 0.175, banks: 96 },
  lighting: {
    sky: 0xd9e9ff, ground: 0x646375, ambient: 0.98,
    keyColor: 0xf1f5ff, key: 1.45, reflections: 0.65,
    board: 12, furnace: 10,
  },
};
