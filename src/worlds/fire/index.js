import { Scene, Vector3 } from 'three';
import { disposeScene } from '../../runtime/assets.js';
import { getGlowTexture } from '../../shared/helpers/assets.js';
import { createRandom } from '../../shared/helpers/random.js';
import { createAtmosphere } from './atmosphere.js';
import { createFires } from './fire.js';
import { createLava } from './lava.js';
import { createRockPlatforms } from './platforms.js';
import { createSkyRavens } from './ravens.js';
import { createScenery } from './scenery.js';
import { FIRE } from './settings.js';
import { createSky } from './sky.js';
import { createFireStory } from './story.js';
import { createTemple } from './temple.js';
import { createTerrain, heightAt, isLava } from './terrain.js';

const { camera: CAMERA, lighting: { bloom: BLOOM }, places: PLACES } = FIRE;
const { seeds: RANDOM_SEEDS } = FIRE.effects;
const { roam: ROAM } = FIRE.terrain;
const AUDIO = {
  music: 'fire.music',
  ambience: ['fire.ambience.lava', 'fire.ambience.ravens', 'fire.ambience.lightning'],
  cues: ['fire.heartbeat', 'fire.campfire', 'fire.raven.flyby', 'fire.raven.drop', 'wick.scared', 'shared.obtain'],
};
const WORLD_INFO = {
  world: 'Fire',
  name: 'Amber Chapel',
  objective: 'Obtain a fire source'
};

const walkBounds = {
  minX: ROAM.x - ROAM.radius,
  maxX: ROAM.x + ROAM.radius,
  minZ: ROAM.z - ROAM.radius,
  maxZ: ROAM.z + ROAM.radius,
};

function constrainMovement(position, previousX, previousZ) {
  const { x, z } = position;
  if (Math.hypot(x - ROAM.x, z - ROAM.z) > ROAM.radius || isLava(x, z, heightAt(x, z))) {
    position.x = previousX;
    position.z = previousZ;
  }
}

export function createWorld(context) {
  const { audio, camera, player, renderer, ui, viewCamera } = context;
  const scene = new Scene();
  scene.name = 'Amber Chapel';

  const [x, z] = PLACES.spawn;
  const safeSpawn = new Vector3(x, heightAt(x, z), z);
  const time = { value: 0 };
  const heartPosition = new Vector3();
  const entryClipDistance = viewCamera.far;
  let glowTexture;
  let atmosphere;
  let fires;
  let lava;
  let animateRavens;
  let sky;
  let temple;
  let scenery;
  let story;
  let heartbeat;
  const surfaces = { floorHeight: heightAt, walkBounds, constrainMovement, safeSpawn };
  let startedAt;

  return {
    scene,
    bloom: BLOOM,
    surfaces,
    async prepare(signal) {
      signal.throwIfAborted();
      glowTexture = getGlowTexture();
      const random = createRandom(RANDOM_SEEDS.effects);
      atmosphere = createAtmosphere(scene, { time, glowTexture });
      const { heightMap } = createTerrain(scene, time, renderer.capabilities.getMaxAnisotropy());
      lava = createLava(scene, { time, heightMap });
      fires = createFires(scene, { time, random, glowTexture });
      sky = createSky(scene, { time, fires, random });
      temple = createTemple(scene, { time, lava, fires });
      scenery = createScenery(scene, { time, lava, fires, runes: temple.runes });
      fires.finish();

      const rocks = createRockPlatforms(scene);
      animateRavens = createSkyRavens(scene, temple.heart.getWorldPosition(heartPosition), rocks.summit.y);
      surfaces.platforms = rocks.platforms;
      surfaces.advancePlatforms = rocks.advancePlatforms;
      story = createFireStory({
        ...context, ...rocks, scene, safeSpawn, floorHeight: heightAt,
        showBanner: () => ui.banner.activate(WORLD_INFO),
      });
      await audio.prepare(AUDIO, signal);
    },
    enter() {
      player.root.rotation.set(0, Math.PI, 0);
      player.setPose('idle');
      player.teleport(safeSpawn);
      scene.add(player.root);

      viewCamera.far = CAMERA.far;
      viewCamera.updateProjectionMatrix();
      camera.setFloorHeight(heightAt);
      camera.resetOrbit({ pitch: CAMERA.pitch });
      audio.enter(AUDIO);
      story.enter();
    },
    get skipCheckpoint() { return story.skipCheckpoint; },
    skip(checkpointId) { return story.skip(checkpointId); },
    reveal() { story.reveal(); },
    update(dt) { story.update(dt); },
    present(elapsed) {
      startedAt ??= elapsed;
      time.value = elapsed - startedAt;
      temple.animate(time.value);
      animateRavens(time.value);
      temple.heart.getWorldPosition(heartPosition);
      if (!heartbeat && audio.isReady()) {
        heartbeat = audio.play('fire.heartbeat', {
          position: heartPosition,
          loop: true,
          delay: FIRE.audio.heartbeatDelayMs,
        });
        fires.startAudio(audio);
      }
      heartbeat?.setPosition(heartPosition);
      scenery.animate(time.value);
      sky.update(time.value, viewCamera.position);
      lava.update(viewCamera.position);
      atmosphere.update(player.position);
    },
    exit() {
      story.exit();
      player.root.removeFromParent();
      camera.setFloorHeight();
      viewCamera.far = entryClipDistance;
      viewCamera.updateProjectionMatrix();
    },
    dispose() {
      disposeScene(scene, new Set([glowTexture]));
      temple?.runes.dispose();
    },
  };
}
