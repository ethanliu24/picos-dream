// Fire art direction. Distances are world units, colors are sRGB, intensities are linear.
export const fireStyle = {
  bloom: { strength: 0.05, radius: 0.1, threshold: 0.97 },
  seed: 7193,
  grounds: {
    halfWidth: 42, nearZ: 29, farZ: -57, border: 5, gridSpacing: 0.36,
    hillHeight: 2.65, hillFrequency: .085, soil: '#294533', clay: '#486b44', lichen: '#73905c',
    noiseScale: 0.19, grainScale: 8, grain: 0.32, roughness: 0.96,
  },
  sky: [[0,'#f5afcb'],[.25,'#dc92bf'],[.4,'#bb81b9'],[.5,'#946fa4'],
    [.65,'#73578f'],[1,'#493767']],
  fog: { color: '#896b9a', density: 0.011 },
  bridge: { z: -19.5, width: 1.15, bankOverlap: 1.05, endHeight: .07, archHeight: .57 },
  flight: {
    risingFraction: .42, launchHeight: [3,6], ceiling: [21,34], riseSpeed: [.28,.85], fadeFraction: .12,
    hoverHeight: [5,27], hoverRange: [.4,1.6], hoverSpeed: [.18,.72],
    mapPadding: 9, size: [.12,.53], paper: '#ff985c', flame: '#ffdfa0', halo: '#ffa75f', haloOpacity: .23,
    upper: { count: 220, launchHeight: [32,40], hoverHeight: [38,57], ceiling: [54,68], size: [.25,.65] },
  },
  mist: [
    { tint: '#dec2da', cloud: '172,157,205', opacity: 0.68 },
    { tint: '#c5c9df', cloud: '116,148,190', opacity: 0.62 },
    { tint: '#edb4bd', cloud: '205,153,177', opacity: 0.56 },
  ],
  // Layers specify signed-side X distances, Y, Z, width and height ranges.
  mistBanks: [
    { count: 12, x: [7,13], y: [.35,1.4], z: [-2,9], width: [6,14], height: [1.4,2.8] },
    { count: 32, x: [6.5,12.5], y: [1.2,9.5], z: [-34,6], width: [6,11], height: [1.4,3.3] },
    { count: 28, x: [15,42], y: [1,4], z: [-57,29], width: [8,15], height: [1.3,3.3] },
    { count: 23, x: [0,40], y: [3,12], z: [-82,-59], width: [14,27], height: [3,6.6] },
    { count: 9, x: [0,43], y: [9,17], z: [-91,-65], width: [15,25], height: [2.4,4.8] },
  ],
  mistDrift: { speed: [.08,.2], x: .38, y: .13, z: .28 },
  fireflies: {
    courseLayers: [[260,.5,7],[260,6,14],[220,12,22]], meadowCount: 425,
    color: '#ffc18c', size: .37, opacity: .77, amplitude: [.13,.16], speed: [.5,.8],
  },
  // Width, depth, offset from far walking edge, base elevation, height, color, phase.
  ridges: [[160,24,-26,-13,25,'#68637c',.4],[198,28,-48,-17,31,'#555775',1.7],
    [238,30,-73,-21,38,'#414c69',2.8]],
  lighting: {
    sky: '#e2d8ed', bounce: '#c58877', fill: 1.42,
    key: '#ffe0cb', strength: 1.65, direction: [-8, 12, 5],
    entry: '#ff9766', entryStrength: 28, entryReach: 11, entryPosition: [0,2,2],
    // Color, strength, reach, X, height above ground, Z.
    landmarks: [
      ['#ffbb80',12,15,-12.5,3.18,-19.5], ['#ffa969',9,12,-19,3,-20],
      ['#ffbe83',13,16,12.6,4,-22], ['#ffbd80',8,12,18,3.5,-36],
      ['#83b8d1',4,9,9,1.8,-20],
    ],
    gateLamp: { color: '#ffb77b', strength: 8.5, reach: 13, position: [-6.2,2.1,-8], flicker: .5, speed: .7 },
    landmarkStrength: 1, landmarkReach: 1,
  },
  lacquer: '#b32932', cinnabar: '#ed392f', paper: '#ff5141', gold: '#efb75f',
  ivory: '#ffdfa6', ink: '#392938', jade: '#54716b',
  glow: { lacquer: 0.18, festivalPaper: 0.95, animalPaper: 0.7, tassel: 0.36,
    lanternBody: 0.82, landingSurface: 0.48, goldTrim: 0.32, halo: 0.78, candles: 3.2 },
  get surfaces() {
    return {
      paving: { color: 0x566075, roughness: 0.92 },
      paleStone: { color: 0x818092, roughness: 0.82 },
      foundation: { color: 0x303b51, roughness: 0.95 },
      timber: { color: 0x58383e, roughness: 0.84 },
      festivalRed: { color: this.cinnabar, roughness: 0.75, emissive: this.lacquer, emissiveIntensity: this.glow.lacquer },
      lacquerWood: { color: this.lacquer, roughness: 0.65 },
      roofTile: { color: 0x293e50, roughness: 0.76 },
      roofEdge: { color: 0x405366, roughness: 0.8 },
      carvedJade: { color: this.jade, roughness: 0.64 },
      gilding: { color: this.gold, metalness: 0.52, roughness: 0.44 },
      castBronze: { color: 0x78634d, metalness: 0.65, roughness: 0.4 },
      redPaper: { color: this.paper, emissive: this.cinnabar, emissiveIntensity: this.glow.festivalPaper, roughness: 0.78 },
      amberPaper: { color: 0xe8ad69, emissive: 0xd18a45, emissiveIntensity: 1.1, roughness: 0.72 },
      pond: { color: 0x354b61, emissive: 0x142c42, emissiveIntensity: 0.34, metalness: 0.48, roughness: 0.2 },
      pondRipples: { color: 0x91a3ae, roughness: 0.2, metalness: 0.55 },
      lilyPad: { color: 0x395e4b, roughness: 0.82 },
      lotus: { color: 0xe5a8a0, emissive: 0x572d40, emissiveIntensity: 0.18, roughness: 0.65 },
      paleLotus: { color: 0xe5cda4, roughness: 0.65 },
      pathStone: { color: 0x687183, roughness: 0.34, metalness: 0.18, emissive: 0x101a2a, emissiveIntensity: 0.12 },
      crystal: { color: 0x8daab2, emissive: 0x286f82, emissiveIntensity: 1.05, metalness: 0.42, roughness: 0.24 },
      crystalTip: { color: 0xb2c6cd, emissive: 0x5592a0, emissiveIntensity: 1.5, metalness: 0.28, roughness: 0.2 },
      warmFlower: { color: 0xf0bd91, emissive: 0x8d482c, emissiveIntensity: 0.85, roughness: 0.65 },
      coolFlower: { color: 0x9ab7bd, emissive: 0x397b83, emissiveIntensity: 0.8, roughness: 0.6 },
    };
  },
  lanternPaper: [[0,'#ffda95'],[0.32,'#ffa25f'],[0.68,'#f85a3f'],[1,'#b82532']],
  petals: { size: [.048,.013,.085], colors: ['#cf798d','#bb647d','#eeb0ac'], drifts: 170, perDrift: 23 },
  vegetation: { bark: '#564348', pineShadow: '#1e4140', pine: '#2c5a4d', pineTip: '#406956',
    rock: '#485568', rockLight: '#667080', moss: '#263f30' },
  scatter: { rocks: 175, pines: 126, flowers: 490, crystals: 40, skyLanterns: 620 },
  grotto: {
    // Center, facing, span and height. The opening follows the local footpath.
    arches: [[-29,-22,0.45,12,10],[26,-36,-0.7,13,11],[-23,15,1.1,10,8],[31,9,0.2,11,8]],
    thickness: 2.5, depth: 3.6, segments: 32, facets: 14,
    roughness: .94, buriedDepth: 1.2, footBulge: 1.35, crownTaper: .4, erosion: 0.26, strata: '#797683', shade: '#414957', bandScale: 3.4,
  },
  procession: {
    spacing: 12, jitter: 2.4, scale: [0.77,1.25], routeClearance: 9,
    postHeight: 1.35, postRadius: .055, tasselLength: 0.34, tasselRadius: .045, hareFraction: .5, paperRoughness: .79, eye: '#301d23',
  },
  river: { centerX: -4.7, bends: [[2.1,.17],[.7,.37]], width: 1.65, widthVariation: .4, widthFrequency: .27,
    paper: '#f99a92', flame: '#ffcf72', reeds: '#476269', reedClusters: 410,
    spacing: 3, low: '#203143', high: '#53817b', reflection: '#ff984f', glint: 1.45,
    // Downstream and sideways speeds in world units/second and radians/second respectively.
    boatSpeed: .56, laneSpread: .34, swayRange: [.12,.31], swaySpeed: [.35,.8],
    haloSize: 1.05, haloOpacity: .48, flicker: .11, flickerSpeed: 5.3,
    // Keep the ribbon above the mud even at the troughs of its waves.
    level: .055, waveHeight: .021, waveScale: 2, currentSpeed: .68,
    rippleStrength: .085, skyReflection: .84, foam: .16, bankOpacity: .68 },
};
