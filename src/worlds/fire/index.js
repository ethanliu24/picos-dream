import { festivalFloorHeight } from './bridge.js';
import { Vector3 } from 'three';
import { disposeScene } from '../../runtime/assets.js';
import { createScenery } from './scenery.js';
import { createFireStory } from './story.js';
import { fireStyle } from './settings.js';

const AUDIO = {
  music: 'fire.music',
  ambience: ['fire.ambience.crowd'],
  cues: ['seagull.fly', 'seagull.drop', 'latern.move'],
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
  const showBanner = () => ui.banner.activate(WORLD_INFO);
  const story = createFireStory({ ...context, ...scenery, summit: platforms.at(-1), safeSpawn, showBanner });

  return {
    scene,
    bloom: fireStyle.bloom,
    surfaces: { floorHeight: festivalFloorHeight, platforms, advancePlatforms, walkBounds, safeSpawn },
    prepare: signal => audio.prepare(AUDIO, signal),
    enter() {
      player.root.rotation.set(0, Math.PI, 0);
      player.setPose('idle');
      player.teleport(safeSpawn);
      camera.resetOrbit({ pitch: 0.18 });
      scene.add(player.root);
      audio.enter(AUDIO);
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
