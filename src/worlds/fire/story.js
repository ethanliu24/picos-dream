import { MathUtils, Vector3 } from 'three';
import { createReturnRing } from '../../shared/props/return-ring.js';
import { canReturn } from '../../state/progress.js';
import { descent, fright, gift, intro, relief, rescue } from './lines.js';
import { createCandle } from '../../shared/props/candle.js';
import { FIRE } from './settings.js';
import { createSeagull, createWick } from './wick.js';

const OPENING_SECONDS = 1.8;
const LAST_JUMP_SECONDS = 0.8;
const PASS_SECONDS = 2.7;
const FRIGHT_AT = 2.2;
const SHAKE_SECONDS = 0.38;
const WICK_PERCH_OFFSET = new Vector3(0, 0, -0.32);

export function createFireStory({
  scene, summit, summitRock, firstRock, lastStep, safeSpawn, floorHeight,
  camera, player, ui, controls, interactions, progress, travel, audio, signal, showBanner,
}) {
  const perch = summitRock.position.clone();
  const wickPoint = perch.clone().add(WICK_PERCH_OFFSET);
  const { cameraEye, cameraTarget } = FIRE.seagull;
  const [birdEyeX, birdEyeY, birdEyeZ] = cameraEye;
  const birdShotTarget = wickPoint.clone().add(new Vector3(...cameraTarget));
  const birdForward = FIRE.platforms.summit.depth / 2 + FIRE.seagull.edgeClearance - WICK_PERCH_OFFSET.z;
  const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const wick = createWick();
  const candle = createCandle();
  const gull = createSeagull({
    forward: birdForward,
    onFly: () => audio.play('seagull.fly'),
    onDrop: position => audio.play('seagull.drop', { position }),
  });
  const ring = createReturnRing(safeSpawn);
  const ringColor = ring.material.color.clone();
  summitRock.add(wick.root);
  scene.add(ring, candle, gull.root, gull.speck);
  candle.visible = gull.root.visible = gull.speck.visible = false;

  let phase = 'arrival';
  let time = 0;
  let releaseOpening;
  let reachedRocks = false;
  const unregister = [];
  const complete = () => canReturn('fire', progress.read());
  const say = (...lines) => ui.say({ speaker: 'Wick', lines }, signal);
  const onSummit = ({ x, y, z }) => Math.abs(y - summit.y) <= 1e-5 && summit.contains(x, z);

  function showReturn() {
    phase = 'complete';
    ring.material.color.copy(ringColor);
    ui.objective('Return through the yellow ring when ready', ring.position);
  }

  function shot(point, x, y, z, seconds) {
    camera.shot({ eye: point.clone().add(new Vector3(x, y, z)), lookAt: point, seconds });
  }

  function play(sequence) {
    const release = controls.acquire('story');
    return sequence().catch(error => {
      if (!signal.aborted) console.error('Fire story failed', error);
    }).finally(release);
  }

  function beginClimb() {
    phase = 'climb';
    camera.releaseShot();
    ui.objective('Head up the temple stairs to the floating rocks', firstRock.position);
  }

  function rescueScene() {
    phase = 'rescue';
    ui.objective('');
    const pair = player.position.clone().lerp(perch, 0.5).add(new Vector3(0, 0.5, 0));
    shot(pair, 2.2, 0.9, 2.1);
    void play(async () => {
      await say(rescue);
      camera.releaseShot();
      phase = 'pickup';
    });
  }

  function pickUp() {
    phase = 'pickup-line';
    wick.root.position.set(0.01, -0.23, 0.17);
    wick.root.rotation.set(0.35, -0.35, -0.42);
    wick.root.scale.setScalar(0.8);
    wick.pose('carried');
    player.setHeld(wick.root);
    return play(async () => {
      await say(descent);
      phase = 'descent';
      ui.objective('Carry Wick down to solid ground');
    });
  }

  function resolve() {
    phase = 'resolution';
    ui.objective('');
    player.setHeld(null);
    scene.add(wick.root);
    const { x, y, z } = player.position;
    const nearby = [x + 0.85, x - 0.85].find(side => Math.abs(floorHeight(side, z) - y) < 0.45);
    wick.root.position.set(nearby ?? x, nearby === undefined ? y : floorHeight(nearby, z), z);
    wick.root.rotation.set(0, 0, 0);
    wick.root.scale.setScalar(1);
    wick.pose('recovering');
    const pair = player.position.clone().lerp(wick.root.position, 0.5).add(new Vector3(0, 0.45, 0));
    shot(pair, 0.2, 1.05, 3.1);

    void play(async () => {
      await say(relief);
      wick.pose('relieved');
      candle.position.copy(wick.root.position).add(new Vector3(-0.19, 0.44, 0.26));
      candle.visible = true;
      await say(gift);
      candle.visible = false;
      if (progress.apply('earnCandle').changed) audio.play('shared.obtain', { position: candle.position });
      camera.releaseShot();
      if (complete()) showReturn();
    });
  }

  return {
    enter() {
      wick.root.position.copy(lastStep.position).sub(perch);
      wick.pose('proud');
      unregister.push(interactions.register({
        id: 'carry-wick', point: wickPoint, radius: 2.1,
        label: 'Carry Wick', enabled: () => phase === 'pickup' && onSummit(player.position), run: pickUp,
      }));
      unregister.push(interactions.register({
        id: 'return', point: safeSpawn, label: 'Return to the Overworld',
        enabled: complete, run: travel.returnHome,
      }));

      if (complete()) {
        scene.add(wick.root);
        wick.root.position.copy(safeSpawn).add(new Vector3(1.65, 0, 0));
        wick.root.position.y = floorHeight(wick.root.position.x, wick.root.position.z);
        wick.pose('relieved');
        showReturn();
      } else {
        ring.material.color.setHex(0x9d7a40);
      }
    },
    reveal() {
      if (phase === 'complete') showBanner();
    },
    update(dt) {
      const previousTime = time;
      time += dt;
      switch (phase) {
        case 'arrival':
          phase = 'last-jump';
          time = 0;
          releaseOpening = controls.acquire('story');
          shot(perch.clone().add(new Vector3(0, -0.3, 0)), -5.8, 3.2, 7.2, 0);
          break;
        case 'last-jump': {
          const jump = MathUtils.clamp((time - 0.28) / LAST_JUMP_SECONDS, 0, 1);
          wick.root.position.copy(lastStep.position).sub(perch).lerp(WICK_PERCH_OFFSET, jump);
          wick.root.position.y += Math.sin(jump * Math.PI) * 0.85;
          wick.root.rotation.y = jump < 1
            ? Math.atan2(perch.x - lastStep.position.x, wickPoint.z - lastStep.position.z)
            : 0;
          if (time < OPENING_SECONDS) break;
          phase = 'intro';
          shot(birdShotTarget, ...cameraEye);
          void play(async () => {
            await say(intro);
            phase = 'gull';
            time = 0;
            gull.root.visible = true;
          });
          break;
        }
        case 'gull': {
          gull.fly(wickPoint, time);
          const descentLook = MathUtils.smoothstep(time, 1.05, 2.06);
          const sideLook = MathUtils.lerp(0.9, -0.25, MathUtils.smoothstep(time, 0, 1.05));
          const scared = time > FRIGHT_AT;
          wick.pose(scared ? 'scared' : 'proud', time, sideLook * (1 - descentLook), descentLook);
          if (scared && previousTime <= FRIGHT_AT) audio.play('wick.scared', { position: wickPoint });
          const shakeTime = Math.max(0, time - FRIGHT_AT);
          if (shakeTime > 0 && !reducedMotion?.matches) {
            const strength = 0.14 * (1 - MathUtils.smoothstep(shakeTime, 0, SHAKE_SECONDS));
            shot(birdShotTarget, birdEyeX + Math.sin(shakeTime * 63) * strength,
              birdEyeY + Math.sin(shakeTime * 87) * strength * 0.55, birdEyeZ, 0);
          }
          if (time < PASS_SECONDS) break;
          gull.root.visible = gull.speck.visible = false;
          phase = 'fright';
          void play(async () => {
            await say(fright);
            signal.throwIfAborted();
            beginClimb();
            releaseOpening();
            showBanner();
          });
          break;
        }
        case 'fright':
          wick.pose('scared', time);
          break;
        case 'climb':
        case 'pickup':
          wick.pose('scared', time);
          if (phase === 'climb') {
            if (!reachedRocks && player.position.y >= firstRock.position.y) {
              reachedRocks = true;
              ui.objective('Climb the floating rocks to Wick', perch);
            }
            if (onSummit(player.position)) rescueScene();
          }
          break;
        case 'descent':
          wick.pose('carried', time);
          if (player.position.y <= floorHeight(player.position.x, player.position.z) + 1e-5) resolve();
          break;
      }
    },
    exit() {
      releaseOpening?.();
      for (const remove of unregister) remove();
      camera.releaseShot();
      if (wick.root.parent !== scene && wick.root.parent !== summitRock) {
        player.setHeld(null);
        scene.add(wick.root);
      }
    },
  };
}
