export const OVERWORLD = {
  bloom: { strength: 0.22, radius: 0.75, threshold: 0.97 },
  title: {
    islandPosition: [-2, 0, 0], // X, Y, Z in world units for the title scene.
    cameraTarget: [0, -0.3, 0],
    cameraDistance: 38,
    cameraHeight: 7.2,
    fogDensity: 0.022,
  },
  island: {
    areaScale: 3.4,
    baseRadiusX: 9,
    baseRadiusZ: 7,
    edgeInset: 0.6,
    edgeSegments: 112,
    surfaceRings: 30,
    clearingRadii: [6.9, 6.2],
    terrainBlend: 1.65,
    // Each hill or hollow is [centerX, centerZ, widthX, widthZ, elevation].
    // The first four values are fractions of the island's horizontal radii.
    terrain: [
      [0.65, 0.3, 0.32, 0.52, 1.55],
      [0.37, -0.65, 0.33, 0.25, 1.18],
      [-0.72, -0.22, 0.27, 0.38, 0.97],
      [-0.59, 0.37, 0.3, 0.27, -0.35],
      [-0.12, 0.75, 0.29, 0.26, 0.54],
    ],
  },
  landmarks: {
    // Landmark positions are fractions of the island's horizontal radii.
    fountain: { position: [-0.59, 0.36], radius: 0.88, scale: 1, droplets: 30, flowSpeed: 0.8 },
    chimes: { position: [0.68, 0.35], radius: 0.58, scale: 1, swaySpeed: 1.35 },
  },
  garden: {
    grassSamples: 42000,
    pathStoneSpacing: 0.84,
    rimRocks: 112,
    motes: 80,
    // [x fraction, z fraction, trunk height, trunk lean]
    outerTrees: [
      [-0.76, 0.47, 2.70, 0.38], [-0.66, 0.12, 3.20, -0.42], [-0.80, -0.26, 2.45, 0.29],
      [-0.50, -0.58, 2.78, 0.36], [-0.24, -0.79, 2.15, -0.27], [0.27, -0.73, 3.10, 0.42],
      [0.67, -0.55, 2.85, -0.43], [0.78, -0.12, 3.40, 0.31], [0.45, 0.62, 2.40, 0.34],
      [0.10, 0.81, 2.67, -0.30], [-0.32, 0.73, 2.48, 0.31],
    ],
    butterflies: {
      countPerPatch: 3, orbit: 0.85, height: 0.65, speed: 0.92, flapSpeed: 19,
      colors: [0xffcdc1, 0xf4ce8c, 0xb3ece4, 0xcbbdf4],
    },
  },
  decorations: {
    seed: 6211,
    // Placements use horizontal island fractions. Bench headings are in radians.
    lanterns: [[-0.23, 0.43], [-0.41, 0.34], [-0.50, 0.45], [0.25, 0.44], [0.41, 0.56], [0.58, 0.49]],
    benches: [[-0.67, 0.40, -1.42], [0.73, 0.47, 0.55]],
    fernPatches: [[-0.55, 0.24], [-0.72, 0.35], [-0.58, -0.44], [0.25, -0.71], [0.57, 0.55]],
    fernsPerPatch: 4,
    mushroomPatches: [[-0.53, 0.48], [-0.70, 0.16], [-0.62, -0.43], [0.23, -0.73], [0.46, 0.57]],
    mushroomsPerPatch: 6,
    crystalPatches: [[-0.73, -0.39], [0.39, -0.71], [0.76, 0.31]],
    crystalsPerPatch: 4,
  },
  fog: { color: 0xe2dced, density: 0.038 },
  mist: {
    color: 0xdadbec, opacity: 0.43, width: 6.4, height: 1.85, drift: 0.13,
    // A few banks by the outer trees and slopes, away from the hub's main clearing.
    banks: [[-0.64, 0.39], [-0.67, -0.29], [-0.13, -0.81], [0.40, -0.63], [0.68, 0.19], [0.31, 0.72]],
  },
};
