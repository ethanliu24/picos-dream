import { MathUtils, Vector3 } from 'three';
import { disposeScene } from '../../runtime/assets.js';
import { nextDream } from '../../state/progress.js';
import { createHearthStation } from './hearth.js';
import { createOverworldStory } from './story.js';
import { createScenery } from './scenery.js';
import { floorHeight, keepInsideIsland, walkBounds } from './terrain.js';

const LOWER_SECONDS = 0.48;
const SLEEP_SECONDS = 0.75;
const WAKE_PITCH = 0.19;
const FOUNTAIN_LOOP = 'overworld.ambience.fountain';
const CHIMES_LOOP = 'overworld.chimes';
const CAMPFIRE_LOOP = 'shared.campfire';
const SOUP_LOOP = 'soup.boil';

function keepOutsideCottage(position, bounds) {
  const { min, max } = bounds;
  const left = position.x - min.x;
  const right = max.x - position.x;
  const back = position.z - min.z;
  const front = max.z - position.z;
  const nearest = Math.min(left, right, back, front);
  if (nearest <= 0) return;

  if (nearest === left) position.x = min.x;
  else if (nearest === right) position.x = max.x;
  else if (nearest === back) position.z = min.z;
  else position.z = max.z;
}

function keepOutsideCircle(position, center, radius) {
  const x = position.x - center.x;
  const z = position.z - center.z;
  const distance = Math.hypot(x, z);
  if (distance >= radius) return;

  position.x = center.x + (distance ? radius * x / distance : 0);
  position.z = center.z + (distance ? radius * z / distance : radius);
}

const WORLD_INFO = {
  world: 'Overworld',
  name: 'Home',
  objective: 'Fix the calendar',
};

export function createWorld({ audio, camera, controls, interactions, player, progress, signal, travel, ui }) {
  const { scene, bloom, cottageBounds, hammock, hearth, wake, fountain, chimes, animate } = createScenery();
  const story = createOverworldStory({
    ui, controls, progress, signal,
    showBanner: () => ui.banner.activate(WORLD_INFO),
  });
  const station = createHearthStation({ scene, hearth, progress, interactions, controls, floorHeight, audio });
  const cottageFootprint = cottageBounds.clone().expandByScalar(0.22);
  const bed = hammock.point.clone().add(new Vector3(0.33, 0.87, 0));
  let unregisterHammock;
  let unregisterHearth;
  let sleep;
  let objective;
  let fireWasLit;
  let soupWasBubbling;
  const audioProfile = {
    music: 'overworld.music',
    ambience: ['overworld.ambience.wind', 'overworld.ambience.grass', FOUNTAIN_LOOP, CHIMES_LOOP],
    ambiencePositions: {
      [FOUNTAIN_LOOP]: () => fountain.emitter,
      [CHIMES_LOOP]: () => chimes.emitter,
      [CAMPFIRE_LOOP]: () => hearth.position,
      [SOUP_LOOP]: () => station.soupPosition,
    },
    cues: ['hammock.sleep', CAMPFIRE_LOOP, SOUP_LOOP, 'soup.stir'],
  };

  function syncSound() {
    const lit = station.isLit();
    const bubbling = station.isBubbling();
    if (lit === fireWasLit && bubbling === soupWasBubbling) return;
    fireWasLit = lit;
    soupWasBubbling = bubbling;
    const ambience = [...audioProfile.ambience];
    if (lit) ambience.push(CAMPFIRE_LOOP);
    if (bubbling) ambience.push(SOUP_LOOP);
    audio.enter({ ...audioProfile, ambience });
  }

  function refreshObjective() {
    const destination = nextDream(progress.read());
    const stationLabel = station.label();
    const key = stationLabel ?? destination;
    if (objective === key) return;
    objective = key;
    if (stationLabel) {
      ui.objective(stationLabel, station.target());
    } else if (destination && travel.canEnterNext()) {
      ui.objective('Sleep in the hammock to enter the next dream', hammock.point);
    } else if (destination) {
      const name = destination === 'void' ? 'Sun' : destination[0].toUpperCase() + destination.slice(1);
      ui.objective(`The ${name} dream is unavailable in this build`);
    } else {
      ui.objective('');
    }
  }

  return {
    scene,
    bloom,
    surfaces: {
      floorHeight,
      safeSpawn: wake,
      walkBounds,
      constrainMovement(position) {
        keepOutsideCottage(position, cottageFootprint);
        keepOutsideCircle(position, hearth.position, 1.33);
        keepOutsideCircle(position, fountain.root.position, fountain.radius);
        keepOutsideCircle(position, chimes.root.position, chimes.radius);
        keepInsideIsland(position);
      },
    },
    prepare: signal => audio.prepare(audioProfile, signal),
    enter({ spawn }) {
      player.root.rotation.set(0, Math.PI, 0);
      player.setPose('idle');
      player.teleport(wake);
      camera.resetOrbit({ pitch: WAKE_PITCH });
      camera.setObstructions([cottageBounds]);
      camera.setFloorHeight(floorHeight);
      scene.add(player.root);
      unregisterHearth = station.enter();
      syncSound();
      refreshObjective();
      story.enter(spawn);
      unregisterHammock = interactions.register({
        id: 'hammock',
        point: hammock.point,
        enabled: travel.canEnterNext,
        label: 'Sleep in the hammock',
        run() {
          sleep = {
            release: controls.acquire('transition'),
            start: player.position.clone(),
            yaw: Math.atan2(Math.sin(player.root.rotation.y), Math.cos(player.root.rotation.y)),
            elapsed: 0,
          };
          audio.play('hammock.sleep', { position: hammock.point });
        },
      });
    },
    reveal: story.reveal,
    update(dt) {
      station.update(dt);
      syncSound();
      story.update();
      if (sleep) {
        sleep.elapsed += dt;
        const weight = MathUtils.smoothstep(sleep.elapsed, 0, LOWER_SECONDS);
        player.position.lerpVectors(sleep.start, bed, weight);
        player.root.rotation.set(-0.52 * weight, MathUtils.lerp(sleep.yaw, 0, weight), Math.PI * 0.49 * weight);
        hammock.setSag(weight);
        if (sleep.elapsed < SLEEP_SECONDS || travel.enterNext()) return;

        player.root.rotation.set(0, sleep.yaw, 0);
        player.teleport(sleep.start);
        hammock.setSag(0);
        sleep.release();
        sleep = null;
        return;
      }

      // A rising jump can meet an uphill slope before the controller's landing check.
      player.position.y = Math.max(player.position.y, floorHeight(player.position.x, player.position.z));
      refreshObjective();
    },
    present(elapsed) {
      animate(elapsed, player.position);
      station.present(elapsed);
    },
    exit() {
      unregisterHammock?.();
      unregisterHearth?.();
      station.exit();
      sleep?.release();
      sleep = null;
      camera.setObstructions([]);
      camera.setFloorHeight();
      player.root.rotation.set(0, Math.PI, 0);
      player.root.removeFromParent();
    },
    dispose() {
      disposeScene(scene);
    },
  };
}
