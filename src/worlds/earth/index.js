import { Scene, Vector3 } from 'three';
import { dressBasin } from './scenery.js';
import { disposeScene } from '../../runtime/assets.js';
import { canReturn } from '../../state/progress.js';
import { createReturnRing } from '../../shared/props/return-ring.js';
import { BOB_LABEL, createBob, createReaction } from './bob.js';
import { createPotStory } from './story.js';
import { createWheel } from './wheel.js';
import { EARTH } from './settings.js';
import { heightAt } from './terrain.js';
import { SPIRIT_LABEL } from '../../player/spirit.js'

const ARRIVAL = new Vector3(0, 0, 4.8);

const AUDIO = {
  music: 'earth.music',
  ambience: ['earth.ambience.desert', 'earth.ambience.camels', 'earth.ambience.vultures'],
  cues: ['bob.touch', 'bob.drop', 'pot.ignite', 'spinner.spin', 'tumbleweed.move'],
};

const WORLD_INFO = {
  world: 'Earth',
  name: 'Quartz Loam',
  objective: 'Obtain a pot for brewing',
};

export function createWorld({ canvas, player, camera, controls, interactions, ui, signal, progress, travel, audio }) {
  const scene = new Scene();
  scene.name = 'Earth';
  const basin = dressBasin(scene, audio);
  const { radius } = EARTH.terrain;
  const bob = createBob();
  const { x, z } = EARTH.bobStart;
  bob.root.position.set(x, heightAt(x, z), z);
  const reaction = createReaction();
  const ring = createReturnRing(ARRIVAL);
  let phase = 'meet';
  let spinnerLoop;
  const wheel = createWheel({
    canvas, controls, camera,
    onShape: reaction.pop,
    onFinish(shape) {
      spinnerLoop?.stop();
      spinnerLoop = undefined;
      phase = 'wet';
      player.root.visible = true;
      potStory.shaped(shape);
    },
  });
  const potStory = createPotStory({ wheel, ring, scene, camera, controls, interactions, player, progress, travel, ui, audio });
  scene.add(wheel.root, bob.root, ring, reaction.sprite);
  const reactionPoint = new Vector3();
  const unregister = [];

  function greet() {
    phase = 'greeting';
    const release = controls.acquire('story');
    void (async () => {
      try {
        await ui.say({ speaker: BOB_LABEL, lines: ['Hiii my name is Bob, nice to meet you :)'] }, signal);
        await ui.say({ speaker: SPIRIT_LABEL, lines: ["This thing would make a great pot."] }, signal);
        phase = 'pickup';
        ui.objective('Pick up Bob', bob.root.position);
      } catch (error) {
        if (!signal.aborted) console.error('Earth greeting failed', error);
      } finally {
        release();
      }
    })();
  }

  return {
    scene,
    bloom: EARTH.bloom,
    surfaces: {
      floorHeight: heightAt, constrainMovement: basin.constrainMovement, safeSpawn: ARRIVAL,
      walkBounds: { minX: -radius, maxX: radius, minZ: -radius, maxZ: radius },
    },
    prepare: (signal) => audio.prepare(AUDIO, signal),
    enter() {
      player.root.rotation.set(0, Math.PI, 0);
      player.setPose('idle');
      player.teleport(ARRIVAL);
      camera.resetOrbit({ pitch: 0.04 });
      scene.add(player.root);
      potStory.enter();
      if (canReturn('earth', progress.read())) {
        phase = 'complete';
        bob.root.visible = false;
        return;
      }
      ui.objective('Meet Bob', bob.root.position);
      unregister.push(interactions.register({
        id: 'bob', point: bob.root.position, enabled: () => phase === 'pickup', label: 'Pick up Bob',
        run() {
          phase = 'carry';
          audio.play('bob.touch', { position: bob.root.position });
          bob.root.position.set(0.01, -0.18, 0.16);
          bob.root.rotation.y = 0.4;
          player.setHeld(bob.root);
          reaction.pop();
          ui.objective('Take Bob to the pottery wheel', wheel.root.position);
        },
      }));
      unregister.push(interactions.register({
        id: 'wheel', point: wheel.root.position, enabled: () => phase === 'carry',
        label: 'Place Bob on the wheel',
        run() {
          phase = 'shape';
          audio.play('bob.drop', { position: wheel.root.position });
          player.setHeld(null);
          player.root.visible = false;
          ui.objective('');
          wheel.start(bob.root);
          spinnerLoop = audio.play('spinner.spin', { loop: true });
        },
      }));
      audio.enter(AUDIO);
    },
    get skipCheckpoint() { return phase === 'shape' ? 'earth-sculpture' : undefined; },
    skip: wheel.skip,
    reveal() {
      ui.banner.activate(WORLD_INFO);
    },
    update(dt, { actions }) {
      wheel.keepOutside(player.position);
      if (phase === 'meet' && player.position.distanceToSquared(bob.root.position) <= 4) {
        bob.root.rotation.y = Math.atan2(player.position.x - bob.root.position.x, player.position.z - bob.root.position.z);
        greet();
      }
      if (phase === 'shape' && actions.primaryPressed) audio.play('bob.touch', { position: wheel.root.position });
      wheel.update(dt, actions);
      potStory.update(dt);
      const subject = phase === 'shape' || phase === 'wet' ? wheel.turntable : bob.root;
      subject.getWorldPosition(reactionPoint);
      reactionPoint.add(new Vector3(0.47, phase === 'shape' ? 0.45 : 0.56, 0));
      reaction.update(dt, reactionPoint);
    },
    present(elapsed) {
      basin.animate(elapsed, player.position);
      if (phase !== 'shape' && phase !== 'wet') bob.animate(elapsed, phase === 'carry');
    },
    exit() {
      spinnerLoop?.stop();
      spinnerLoop = undefined;
      for (const remove of unregister) remove();
      wheel.exit();
      potStory.exit();
      camera.releaseShot();
      player.root.visible = true;
      if (phase === 'carry') {
        player.setHeld(null);
        scene.add(bob.root);
      }
      player.root.removeFromParent();
    },
    dispose() { disposeScene(scene); },
  };
}
