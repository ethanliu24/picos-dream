import { festivalFloorHeight } from './bridge.js';
import { MathUtils, Vector3 } from 'three';
import { disposeScene } from '../../runtime/assets.js';
import { createScenery } from './scenery.js';
import { createFireStory } from './story.js';
import { fireStyle } from './settings.js';
import { streamCenter, streamFarZ, streamNearZ } from './candle-stream.js';
import { terrainHeight } from './terrain.js';

const AUDIO = {
  music: 'fire.music',
  ambience: ['fire.ambience.crowd', 'shared.river'],
  cues: ['seagull.fly', 'seagull.drop', 'latern.move', 'wick.scared', 'shared.obtain'],
};

const WORLD_INFO = {
  world: 'Fire',
  name: 'Ash Aerie',
  objective: 'Obtain a fire source',
};

export function createWorld(context) {
  const { audio, camera, player, ui } = context;
  const scenery = createScenery();
  const { scene, platforms, advancePlatforms, walkBounds } = scenery;
  const safeSpawn = new Vector3(0, 0, 3.6);
  const riverPosition = new Vector3();
  const wickPosition = new Vector3();
  const sound = {
    ...AUDIO,
    ambiencePositions: {
      'shared.river': listener => {
        const z = MathUtils.clamp(listener.z, streamFarZ, streamNearZ);
        const x = streamCenter(z);
        return riverPosition.set(x, terrainHeight(x, z) + fireStyle.river.level, z);
      },
    },
  };
  const showBanner = () => ui.banner.activate(WORLD_INFO);
  function setScaredLoop(wickRoot) {
    if (!wickRoot) {
      audio.enter(sound);
      return;
    }
    audio.enter({
      ...sound,
      ambience: [...sound.ambience, 'wick.scared'],
      ambiencePositions: {
        ...sound.ambiencePositions,
        'wick.scared': () => wickRoot.getWorldPosition(wickPosition),
      },
    });
  }
  const story = createFireStory({
    ...context, ...scenery, summit: platforms.at(-1), safeSpawn, showBanner, setScaredLoop,
  });

  return {
    scene,
    bloom: fireStyle.bloom,
    surfaces: { floorHeight: festivalFloorHeight, platforms, advancePlatforms, walkBounds, safeSpawn },
    prepare: signal => audio.prepare(sound, signal),
    enter() {
      player.root.rotation.set(0, Math.PI, 0);
      player.setPose('idle');
      player.teleport(safeSpawn);
      camera.resetOrbit({ pitch: 0.18 });
      scene.add(player.root);
      audio.enter(sound);
      story.enter();
    },
    reveal: story.reveal,
    update: story.update,
    present: scenery.animate,
    exit() {
      story.exit();
      player.root.removeFromParent();
    },
    dispose() {
      disposeScene(scene);
    },
  };
}
