// overworld
import overworldMusic from '../assets/overworld/audio/music.mp3?url';
import overworldWind from '../assets/overworld/audio/wind.mp3?url';
import overworldGrass from '../assets/overworld/audio/grass.mp3?url';
import overworldSleep from '../assets/overworld/audio/sleep.mp3?url';

// fire
import fireMusic from '../assets/fire/audio/music.mp3?url';
import fireCrowd from '../assets/fire/audio/crowd.mp3?url';
import seagullFly from '../assets/fire/audio/seagull.mp3?url';
import seagullDrop from '../assets/fire/audio/poop-falling.mp3?url';
import laternPlatform from '../assets/fire/audio/platform.mp3?url';

// earth
import earthMusic from '../assets/earth/audio/music.mp3?url';
import earthDesert from '../assets/earth/audio/desert.mp3?url';
import camels from '../assets/earth/audio/camels.mp3?url';
import vultures from '../assets/earth/audio/vultures.mp3?url';
import potIgnition from '../assets/earth/audio/ignition.mp3?url';
import bobTouch from '../assets/earth/audio/bob-touch.mp3?url';
import bobDrop from '../assets/earth/audio/bob-drop.mp3?url';

// shared
import selection from '../assets/shared/audio/selection.mp3?url';
import jump from '../assets/shared/audio/jump.mp3?url';
import obtain from '../assets/shared/audio/obtain.mp3?url';

// File-backed cue volume uses 1 for the original level. Values above 1 boost it.
const overworldManifest = {
  'overworld.music': { category: 'music', volume: 1.4, file: overworldMusic },
  'overworld.ambience.wind': { category: 'ambience', volume: 2.2, file: overworldWind },
  'overworld.ambience.grass': { category: 'ambience', volume: 1.5, file: overworldGrass },
  'hammock.sleep': { category: 'effects', file: overworldSleep },
};

const fireManifest = {
  'fire.music': { category: 'music', file: fireMusic },
  'fire.ambience.crowd': { category: 'ambience', file: fireCrowd },
  'seagull.fly': { category: 'effects', file: seagullFly },
  'seagull.drop': { category: 'effects', file: seagullDrop },
  'latern.move': { category: 'effects', file: laternPlatform },
};

const earthManifest = {
  'earth.music': { category: 'music', volume: 1.3, file: earthMusic },
  'earth.ambience.desert': { category: 'ambience', volume: 2, file: earthDesert },
  'earth.ambience.camels': { category: 'ambience', file: camels },
  'earth.ambience.vultures': { category: 'ambience', file: vultures },
  'bob.touch': { category: 'effects', volume: 1.3, file: bobTouch },
  'bob.drop': { category: 'effects', volume: 0.85, file: bobDrop },
  'pot.ignite': { category: 'effects', file: potIgnition },
}

const sharedManifest = {
  'shared.interaction': { category: 'effects', volume: 0.8, file: selection },
  'shared.jump': { category: 'effects', volume: 0.8, file: jump },
  'shared.obtain': { category: 'effects', file: obtain },
};

export const audioManifest = {
  'water.shell-siren': { category: 'effects', gain: 0.32, synth: { type: 'sawtooth', hz: 226, filterHz: 620, duration: 0.85 } },
  ...overworldManifest,
  ...fireManifest,
  ...earthManifest,
  ...sharedManifest,
};
