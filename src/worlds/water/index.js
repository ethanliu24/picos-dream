import { MathUtils, Scene, Vector3 } from 'three';
import { disposeScene } from '../../runtime/assets.js';
import { createFinishPass } from '../../runtime/finish-pass.js';
import { createCookingPot } from '../../shared/props/cooking.js';
import { createSky, SKY_COLORS } from './sky.js';
import { createReturnRing } from '../../shared/props/return-ring.js';
import { canReturn } from '../../state/progress.js';
import { createInvestigation } from './investigation.js';
import { LOCKDOWN, SPIRIT_LOCKDOWN_RESPONSE, NO_BUBBLE, PRE_LOCKDOWN_SHORE } from './lines.js';
import { buildShore, LOCKDOWN_HALF_WIDTH } from './shore.js';
import { coastDistance, createTerrain, heightAt, MAP, PLACES, SEA_LEVEL } from './terrain.js';
import { createLandmarks, PIER_PLATFORMS } from './landmark.js';
import { createAtmosphere } from './atmosphere.js';
import { createOcean } from './ocean.js';
import { createFlora } from './flora.js';
import { createBeach } from './beach.js';
import { createCreatures } from './creatures.js';
import { createReef } from './reef.js';
import { createFaucetFill } from './faucet-fill.js';
import { WATER } from './settings.js';
import { SPIRIT_LABEL } from '../../player/spirit.js';

const CLAM_SECONDS = 1.6;
const SHORE_BUFFER = 0.45;
const SUN_DIRECTION = new Vector3(...WATER.lighting.direction).normalize();

function onPier({ x, y, z }) {
  return PIER_PLATFORMS.some(deck =>
    y >= deck.y && x >= deck.minX && x <= deck.maxX && z >= deck.minZ && z <= deck.maxZ);
}

const AUDIO = {
  music: 'water.music',
  ambience: ['water.ambience.waves', 'water.ambience.seagulls', 'water.ambience.seal', 'water.ambience.sail-boat', 'water.ambience.surf-board'],
  cues: ['faucet.fill', 'clam.bubble', 'teal.whistle', 'teal.exposed', 'teal.heartbeat', 'shared.campfire'],
}

const WORLD_INFO = {
  world: 'Water',
  name: 'Lux Cove',
  objective: 'Fill the pot up with water',
};

export function createWorld({ player, camera, controls, interactions, ui, signal, progress, travel, audio, renderer, viewCamera }) {
  const scene = new Scene();
  scene.name = 'Water';
  const time = { value: 0 };
  const shared = { time, sunDirection: SUN_DIRECTION };

  const sky = createSky(scene, shared);
  const atmosphere = createAtmosphere(scene, shared);
  const { heightMap } = createTerrain(scene, time, renderer.capabilities.getMaxAnisotropy());
  const ocean = createOcean(scene, { ...shared, heightMap, sky: SKY_COLORS });

  createFlora(scene, time);
  createReef(scene, time);

  const beach = createBeach(scene);
  const animated = [beach, createLandmarks(scene, time), createCreatures(scene)];
  const shore = buildShore(scene);
  const faucetFill = createFaucetFill(scene, shore.faucetOutlet);
  const finish = WATER.lighting.finish.enabled ? createFinishPass(WATER.lighting.finish) : null;

  const [spawnX, spawnZ] = PLACES.spawn;
  const [exitX, exitZ] = PLACES.exit;
  const safeSpawn = new Vector3(spawnX, heightAt(spawnX, spawnZ), spawnZ);
  const ring = createReturnRing(new Vector3(exitX, heightAt(exitX, exitZ) + 0.04, exitZ));
  const exitNormal = new Vector3(
    heightAt(exitX - 0.5, exitZ) - heightAt(exitX + 0.5, exitZ),
    1,
    heightAt(exitX, exitZ - 0.5) - heightAt(exitX, exitZ + 0.5),
  ).normalize();
  ring.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), exitNormal);
  const surfaces = {
    floorHeight: heightAt,
    walkBounds: {
      minX: MAP.minX + 4, maxX: MAP.minX + MAP.size - 4,
      minZ: MAP.minZ + 4, maxZ: MAP.minZ + MAP.size - 4,
    },
    platforms: PIER_PLATFORMS,
    safeSpawn,
    constrainMovement,
    get waterLevel() { return bubbleTime === 1 ? SEA_LEVEL : undefined; },
  };
  const complete = () => canReturn('water', progress.read());
  const unregister = [];
  const entryClipDistance = viewCamera.far;
  let pot;
  let filling;
  let underwater = false;
  let bubbleTime = 0;
  let clamIdleTime = 0;
  let releaseClam;
  let announcing = false;
  let warned = false;
  let shoreBlocked = false;
  scene.add(ring);
  const investigation = createInvestigation({
    scene, shore, player, camera, ui, signal, progress, audio,
    onResolve() {
      refreshBeach();
      guide();
    },
  });

  function constrainMovement(position, previousX, previousZ) {
    const barrier = shore.barrier;
    const barrierZ = barrier.position.z;
    if (barrier.visible && Math.abs(position.x - barrier.position.x) <= LOCKDOWN_HALF_WIDTH &&
        (previousZ < barrierZ) !== (position.z < barrierZ)) {
      position.z = previousZ;
    }
    if (bubbleTime === 1 || coastDistance(position.x, position.z) >= SHORE_BUFFER || onPier(position)) return;

    shoreBlocked = true;
    // Keep the dry portion of this movement step along the curved waterline.
    let dry = 0;
    let wet = 1;
    for (let i = 0; i < 5; i++) {
      const midway = (dry + wet) / 2;
      const x = MathUtils.lerp(previousX, position.x, midway);
      const z = MathUtils.lerp(previousZ, position.z, midway);
      if (coastDistance(x, z) >= SHORE_BUFFER) dry = midway;
      else wet = midway;
    }
    position.x = MathUtils.lerp(previousX, position.x, dry);
    position.z = MathUtils.lerp(previousZ, position.z, dry);
  }

  function refreshBeach() {
    const filled = progress.read().pot.phase === 'filled';
    const open = complete();
    if (pot) pot.liquid.visible = filled;
    shore.barrier.visible = filled && !open;
    ring.material.color.setHex(open ? 0xffdf61 : 0xb99c58);
  }

  function guide() {
    if (complete()) {
      ui.objective('Return through the yellow ring', ring.position);
    } else if (progress.read().pot.phase === 'empty') {
      ui.objective('Fill the pot at the faucet', shore.faucet);
    } else if (bubbleTime === 1) {
      investigation.guide();
    } else {
      ui.objective('Visit the sleepy clam', shore.clam);
    }
  }

  async function saySpiritLine(line) {
    const lookAt = player.position.clone().add(new Vector3(0, 0.65, 0));
    const eye = new Vector3(-2.35, 1.75, 2.6)
      .applyAxisAngle(player.root.up, player.root.rotation.y)
      .add(lookAt);
    camera.shot({ eye, lookAt });
    try {
      await ui.say(line, signal);
    } finally {
      if (!signal.aborted) camera.releaseShot();
    }
  }

  async function fill() {
    const { phase, shape } = progress.read().pot;
    if (!pot || phase !== 'empty' || filling) return;
    const release = controls.acquire('story');
    const heldPosition = pot.root.position.clone();
    const fullLevel = pot.liquid.position.y;
    try {
      const outlet = shore.faucetOutlet;
      const duration = Math.max(0, WATER.shore.faucetFillMs / 1000);
      if (duration > 0) {
        ui.objective(null);
        player.setHeld(null);
        scene.add(pot.root);
        pot.root.position.set(outlet.x, heightAt(outlet.x, outlet.z) + 0.02, outlet.z);
        camera.shot({
          eye: outlet.clone().add(new Vector3(1.48, 0.82, 1.65)),
          lookAt: outlet.clone().add(new Vector3(0, -0.38, 0)),
          seconds: Math.min(0.32, duration * 0.25),
        });
        faucetFill.update(pot, shape, 0, 0);
        const fillSound = audio.play('faucet.fill', { position: outlet });
        try {
          await new Promise(resolve => {
            filling = { shape, duration, elapsed: 0, resolve };
          });
        } finally {
          fillSound.stop(0.08);
        }
        if (signal.aborted) return;
      }
      faucetFill.stop();
      pot.root.position.copy(heldPosition);
      pot.liquid.position.y = fullLevel;
      pot.liquid.scale.setScalar(1);
      player.setHeld(pot.root);
      const { changed } = progress.apply('fillPot');
      refreshBeach();
      if (!changed) return;
      announcing = true;
      audio.play('teal.whistle', { position: shore.teal.root.getWorldPosition(new Vector3()) });
      camera.shot({
        eye: shore.station.clone().add(new Vector3(2.3, 2.5, 4.5)),
        lookAt: shore.station.clone().add(new Vector3(0, 1.35, 0)),
      });
      await ui.say(LOCKDOWN, signal);
      await saySpiritLine(SPIRIT_LOCKDOWN_RESPONSE);
    } finally {
      if (!signal.aborted) {
        announcing = false;
        camera.releaseShot();
        guide();
      }
      release();
    }
  }

  return {
    scene,
    bloom: WATER.lighting.bloom,
    postProcess: finish ? { pass: finish.pass } : undefined,
    surfaces,
    prepare: (signal) => audio.prepare(AUDIO, signal),
    enter() {
      const { shape, phase } = progress.read().pot;
      if (shape && (phase === 'empty' || phase === 'filled')) {
        pot = createCookingPot(shape);
        pot.root.position.set(-0.03, -0.13, 0.20);
        player.setHeld(pot.root);
      }
      refreshBeach();
      player.teleport(safeSpawn);
      viewCamera.far = 1600;
      viewCamera.updateProjectionMatrix();
      player.root.rotation.set(0, Math.PI, 0);
      player.setPose('idle');
      scene.add(player.root);
      camera.setFloorHeight(heightAt);
      camera.resetOrbit();
      shore.animate(0, player.position, bubbleTime, announcing, clamIdleTime);
      guide();

      unregister.push(interactions.register({
        id: 'faucet', point: shore.faucet, label: 'Fill pot',
        enabled: () => progress.read().pot.phase === 'empty', run: fill,
      }));
      unregister.push(interactions.register({
        id: 'clam', point: shore.clam, label: 'Wake the clam',
        enabled: () => progress.read().pot.phase === 'filled' && bubbleTime === 0,
        run() {
          shore.startClamWake();
          clamIdleTime = 0;
          releaseClam = controls.acquire('story');
          audio.play('clam.bubble', { position: shore.clam });
          camera.shot({
            eye: shore.clam.clone().add(new Vector3(2.8, 1.75, 3.6)),
            lookAt: new Vector3().lerpVectors(shore.clam, player.position, 0.5).add(new Vector3(0, 0.52, 0)),
          });
        },
      }));
      unregister.push(interactions.register({
        id: 'beach-exit', point: ring.position,
        label: () => complete() ? 'Return to the Overworld' : 'Check beach exit',
        run: () => complete() ? travel.returnHome() : saySpiritLine({
          speaker: SPIRIT_LABEL,
          lines: [shore.barrier.visible ? 'The beach is closed.' : 'I still need to fill the pot.'],
        }),
      }));
      unregister.push(...investigation.register(interactions, () => shore.barrier.visible, () => bubbleTime === 1));
      audio.enter(AUDIO);
      audio.play('shared.campfire', { position: beach.campfirePosition, loop: true });
    },
    get skipCheckpoint() {
      return bubbleTime === 1 && shore.barrier.visible && investigation.hasMissingClues
        ? 'water-exploration' : undefined;
    },
    skip: investigation.skipExploration,
    reveal() {
      ui.banner.activate(WORLD_INFO);
    },
    update(dt, { mode, actions }) {
      const blocked = shoreBlocked;
      shoreBlocked = false;
      if (filling) {
        filling.elapsed = Math.min(filling.duration, filling.elapsed + dt);
        faucetFill.update(pot, filling.shape, filling.elapsed / filling.duration, filling.elapsed);
        if (filling.elapsed >= filling.duration) {
          const { resolve } = filling;
          filling = undefined;
          resolve();
        }
      }
      if (releaseClam) {
        bubbleTime = Math.min(1, bubbleTime + dt / CLAM_SECONDS);
        if (bubbleTime === 1) {
          camera.releaseShot();
          releaseClam();
          releaseClam = undefined;
          guide();
        }
      } else {
        clamIdleTime += dt;
      }

      if (bubbleTime === 1 || mode !== 'explore') return;
      if (coastDistance(player.position.x, player.position.z) > 1.2) warned = false;
      if (warned || !blocked || (!actions.moveX && !actions.moveZ)) return;
      warned = true;
      const line = shore.barrier.visible ? NO_BUBBLE : PRE_LOCKDOWN_SHORE;
      void saySpiritLine(line).catch(error => {
        if (!signal.aborted) console.error('Water shoreline dialogue failed', error);
      });
    },
    present(elapsed) {
      time.value = elapsed;
      for (const part of animated) part.animate(elapsed);
      const submerged = atmosphere.update(viewCamera.position, player.position);
      const listenerUnderwater = submerged > 0.5;
      if (listenerUnderwater !== underwater) {
        underwater = listenerUnderwater;
        audio.setFx(underwater ? WATER.audio.underwaterFx : null);
      }
      finish?.update(viewCamera, elapsed, submerged, SUN_DIRECTION);
      sky.update(viewCamera.position, submerged);
      ocean.update(viewCamera.position, submerged);
      shore.animate(elapsed, player.position, bubbleTime, announcing, clamIdleTime);
      investigation.animate(elapsed);
    },
    exit() {
      for (const remove of unregister) remove();
      filling?.resolve();
      filling = undefined;
      releaseClam?.();
      camera.releaseShot();
      camera.setFloorHeight();
      viewCamera.far = entryClipDistance;
      viewCamera.updateProjectionMatrix();
      if (pot) {
        player.setHeld(null);
        scene.add(pot.root);
      }
      player.root.removeFromParent();
    },
    dispose() {
      finish?.pass.dispose();
      disposeScene(scene);
    },
  };
}
