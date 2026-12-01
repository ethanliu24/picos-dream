import {
  CircleGeometry, Group, HemisphereLight,
  Mesh, MeshBasicMaterial, Scene,
  Vector3,
} from 'three';
import { disposeScene } from '../../runtime/assets.js';
import { createWizard, WIZARD_LABEL } from '../../shared/actors/wizard.js';
import { addArena, createShadowMap } from './arena.js';
import { createBoss } from './boss.js';
import { createFinish } from './finish.js';
import { VOID_AFTER_MINIONS, VOID_INTRO } from './lines.js';
import { createMinions } from './minions.js';
import { createDust, createPlanet, createSky, createStars, SUN_DIR } from './space.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FinalShader } from './shader.js';
import { VOID } from './settings.js';

import { floorHeight, ground, keepInside, tiltToFloor, walkRadius } from './surface.js';

const ARRIVAL = ground(new Vector3(0, 0, 5));

const AUDIO = {
  music: 'void.music',
  musicGain: VOID.music.nonCombatGain,
  ambience: ['void.ambience.planet'],
  cues: [
    'minions.spread', 'minions.spin', 'minions.swarm', 'minions.hit', 'shared.player.hit',
    'frog.jump', 'frog.stomp', 'frog.burst', 'frog.tongue', 'frog.teleport', 'frog.ult.charge',
    'void.finisher',
  ],
};

const BATTLE_AUDIO = { ...AUDIO, musicGain: VOID.music.combatGain };

const WORLD_INFO = {
  world: 'Void',
  name: 'Umbra Gap',
  objective: 'Obtain essences and defeat grand wizard',
};

export function createWorld(ctx) {
  const { camera, viewCamera, renderer, player, interactions, progress, signal, ui, previewStage, audio } = ctx;
  const scene = new Scene();
  scene.name = 'Void';
  const light = VOID.lighting;
  scene.add(new HemisphereLight(light.skyColor, light.groundColor, light.ambientStrength));

  const arenaTime = addArena(scene);

  const planet = createPlanet();
  scene.add(planet.group);

  const stars = createStars();
  scene.add(stars);

  const dust = createDust();
  scene.add(dust);

  const wizard = createWizard();
  ground(wizard.position.set(0, 0, -6.25));
  wizard.scale.setScalar(VOID.boss.scale);

  const shadowMap = createShadowMap();
  const shadow = new Mesh(
    new CircleGeometry(0.51, 32).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ map: shadowMap, transparent: true, opacity: 0.42, depthWrite: false }),
  );
  const boss = createBoss(scene, wizard, ctx, shadowMap);
  const finish = createFinish(scene, wizard, ctx, keepInside);
  scene.add(wizard, shadow);

  const postProcess = new ShaderPass(FinalShader);
  postProcess.material.depthTest = false;
  postProcess.material.depthWrite = false;
  const sunPoint = new Vector3();
  const finisherPoint = new Vector3();

  let phase = 'arrival';
  let elapsed = 0;
  let disposeSky;
  let minions;
  let unregisterFinisher;

  function say(lines, done) {
    void ui.say({ speaker: WIZARD_LABEL, lines }, signal).then(() => {
      if (!signal.aborted) done();
    }).catch(error => {
      if (!signal.aborted) console.error('Void dialogue failed', error);
    });
  }

  const waveScene = new Group();
  scene.add(waveScene);

  function startWave() {
    audio.enter(BATTLE_AUDIO);
    minions = createMinions(waveScene, keepInside, shadowMap, camera, audio);
    phase = 'wave';
    ui.objective('Defeat the cubes with the Sword');
    ui.banner.activate(WORLD_INFO);
  }

  function startBoss() {
    phase = 'boss';
    audio.enter(BATTLE_AUDIO);
    boss.start();
    ui.bossHealth(boss.health, { max: boss.maxHealth });
  }

  return {
    get skipCheckpoint() {
      if (phase === 'wave') return 'void-minions';
      if (phase === 'boss') return 'void-boss';
    },
    skip(checkpointId) {
      if (checkpointId === 'void-minions') {
        waveScene.visible = false;
        player.stopMotion();
        phase = 'settling';
        elapsed = 0;
        ui.objective(null);
        return true;
      }
      if (!finish.skipFight()) return false;
      boss.finish();
      player.stopMotion();
      camera.clearShake();
      ui.bossHealth(null);
      audio.enter(AUDIO);
      phase = 'finisher';
      return true;
    },
    scene,
    bloom: VOID.bloom,
    postProcess: { pass: postProcess, encodesOutput: true },
    surfaces: {
      floorHeight,
      constrainMovement: keepInside,
      safeSpawn: ARRIVAL,
      walkBounds: { minX: -walkRadius, maxX: walkRadius, minZ: -walkRadius, maxZ: walkRadius },
    },
    prepare(signal) {
      disposeSky = createSky(renderer, scene);
      return audio.prepare(AUDIO, signal);
    },
    enter() {
      player.teleport(ARRIVAL);
      player.root.rotation.set(0, Math.PI, 0);
      player.setPose('idle');
      camera.resetOrbit(VOID.combatCamera);
      scene.add(player.root);
      unregisterFinisher = interactions.register({
        id: 'void-finisher',
        point: wizard.position,
        radius: VOID.boss.bodyRadius * VOID.boss.scale + 1.6,
        enabled: () => phase === 'boss' && boss.finisherReady,
        label: 'Finish the Wizard',
        run() {
          boss.finish();
          phase = 'finisher';
          ui.bossHealth(null);
          finish.start();
        },
      });
      if (finish.enter()) phase = 'finisher';
      else if (previewStage === 'finisher') {
        phase = 'boss';
        boss.stageFinisher();
        ui.bossHealth(boss.health, { max: boss.maxHealth });
      } else if (previewStage === 'boss' || (previewStage !== 'arrival' && progress.read().completed.includes('sun'))) {
        startBoss();
        return;
      }
      audio.enter(AUDIO);
    },
    reveal() {
      if (phase !== 'arrival') ui.banner.activate(WORLD_INFO, { announce: previewStage !== 'finisher' });
    },
    update(dt, { mode }) {
      keepInside(player.position);
      boss.updateFeedback(dt);
      if (phase === 'finisher') finish.update(dt);
      if (mode !== 'explore' && !(phase === 'boss' && boss.focusing && mode === 'story')) return;
      elapsed += dt;
      if (phase === 'arrival' && elapsed >= 0.5) {
        phase = 'intro';
        say(VOID_INTRO, startWave);
      } else if (phase === 'wave' && minions.update(dt, player)) {
        phase = 'settling';
        ui.objective(null);
        elapsed = 0;
      } else if (phase === 'settling') {
        if (waveScene.visible) minions.update(dt, player);
        if (elapsed < 0.65) return;
        phase = 'reaction';
        say(VOID_AFTER_MINIONS, startBoss);
        audio.enter(AUDIO);
      } else if (phase === 'boss') {
        const previousHealth = boss.health;
        const wasFocusing = boss.focusing;
        boss.update(dt);
        if (boss.health !== previousHealth && boss.finisherReady) audio.enter(AUDIO);
        if (boss.health !== previousHealth || boss.focusing !== wasFocusing) {
          ui.bossHealth(boss.focusing ? null : boss.health, { max: boss.maxHealth });
        }
      }
    },
    present(time) {
      const { uAspect, uSun, uSunVis, uBossFocus, uFinisher, uFinisherCenter } = postProcess.uniforms;
      viewCamera.updateMatrixWorld();
      sunPoint.copy(SUN_DIR).multiplyScalar(100).add(viewCamera.position).project(viewCamera);
      uAspect.value = viewCamera.aspect;
      uSun.value.set(sunPoint.x * 0.5 + 0.5, sunPoint.y * 0.5 + 0.5);
      uSunVis.value = Number(Math.abs(sunPoint.x) < 1 && Math.abs(sunPoint.y) < 1 && Math.abs(sunPoint.z) < 1);
      uBossFocus.value = boss.focusAmount;
      uFinisher.value.copy(finish.grade);
      if (finish.grade.y || finish.grade.w) {
        finisherPoint.copy(finish.gradeCenter).project(viewCamera);
        uFinisherCenter.value.set(finisherPoint.x * 0.5 + 0.5, finisherPoint.y * 0.5 + 0.5).clampScalar(0.12, 0.88);
      }
      arenaTime.value = time;
      planet.uniforms.uTime.value = time;
      dust.material.uniforms.uScroll.value = time * 5;
      stars.material.uniforms.uTime.value = time;
      stars.material.uniforms.uDpr.value = renderer.getPixelRatio();
      const { x, y, z } = player.position;
      const floor = floorHeight(x, z);
      const height = Math.max(0, y - floor);
      shadow.position.set(x, floor + 0.015, z);
      tiltToFloor(shadow, x, z);
      shadow.material.opacity = 0.68 / (1 + height);
      shadow.scale.setScalar(1 + height * 0.18);
      shadow.visible = player.root.visible;
      minions?.present(viewCamera);
      boss.animate(time, phase === 'finisher' && Math.abs(wizard.rotation.z) > 0.05, viewCamera);
    },
    exit() {
      unregisterFinisher?.();
      boss.exit();
      finish.exit();
      camera.clearShake();
      camera.releaseShot();
      player.root.removeFromParent();
    },
    dispose() {
      postProcess.dispose();
      disposeSky?.();
      disposeSky = undefined;
      disposeScene(scene);
    },
  };
}
