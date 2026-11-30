import {
  AdditiveBlending, BufferGeometry, Float32BufferAttribute, Group, MathUtils, Mesh, MeshBasicMaterial,
  Points, PointsMaterial, SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { createShockRing } from './shock-ring.js';
import { floorHeight } from './surface.js';

const MOTE_COUNT = 36;

export function createWizardUltimate(scene, wizard, pose, ctx, tuning, bodyRadius, strikePlayer) {
  const { audio, camera, controls, player, viewCamera } = ctx;
  const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const sigil = createShockRing(scene, 0xe6b5ff);
  const jumpSpacing = Math.max(0.01, tuning.jumpSpacing);
  const jumpDuration = Math.max(0.01, Math.min(tuning.jumpDuration, tuning.warning, jumpSpacing));
  const colors = [0xe195ff, 0xc99aff];
  const pulses = Array.from({ length: Math.max(1, Math.floor(tuning.jumpCount)) }, (_, index) => ({
    landingTime: tuning.warning + index * jumpSpacing,
    ring: createShockRing(scene, colors[index % colors.length]),
    hit: false,
  }));
  const magic = new Group();
  const core = new Mesh(new SphereGeometry(1, 24, 16), new MeshBasicMaterial({ color: 0xffd7ff, toneMapped: false }));
  const orbitGeometry = new TorusGeometry(1, 0.028, 8, 56);
  const orbitMaterial = new MeshBasicMaterial({ color: 0xd996ff, toneMapped: false });
  const orbit = new Mesh(orbitGeometry, orbitMaterial);
  const crossOrbit = new Mesh(orbitGeometry, orbitMaterial);
  const motesGeometry = new BufferGeometry();
  const motesPositions = new Float32BufferAttribute(new Float32Array(MOTE_COUNT * 3), 3);
  motesGeometry.setAttribute('position', motesPositions);
  const motes = new Points(motesGeometry, new PointsMaterial({
    color: 0xf2aeff, size: 0.12, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
  }));
  motes.frustumCulled = false;
  magic.add(core, orbit, crossOrbit, motes);
  magic.visible = false;
  scene.add(magic);

  const eye = new Vector3();
  const lookAt = new Vector3();
  const offset = new Vector3();
  const initialRadius = Math.max(0, bodyRadius - 0.14);
  const waveDuration = (tuning.waveRadius - initialRadius) / tuning.waveSpeed;
  let release;
  let playerWasVisible;
  let elapsed = 0;
  let groundY;

  function leaveFocus() {
    if (!release) return;
    player.root.visible = playerWasVisible;
    release();
    release = undefined;
    camera.releaseShot(reducedMotion ? 0 : tuning.focusOut);
  }

  function gather(amount, time) {
    const scale = wizard.scale.x;
    const spin = reducedMotion ? 0 : time;
    magic.visible = true;
    magic.position.set(-scale * 0.42, scale * (0.49 + amount * 0.25), scale * 0.39);
    wizard.localToWorld(magic.position);
    core.scale.setScalar(scale * (0.035 + amount * 0.115));
    orbit.scale.setScalar(scale * (0.14 + amount * 0.10));
    crossOrbit.scale.copy(orbit.scale).multiplyScalar(0.83);
    orbit.rotation.set(1.05, spin * 2.9, spin * 4.3);
    crossOrbit.rotation.set(-0.65, spin * -2.1, 0.7);
    for (let i = 0; i < MOTE_COUNT; i++) {
      const angle = i * 2.4 + spin * (1.4 + (i % 3) * 0.24);
      const drift = 1 - (i / MOTE_COUNT + spin * 1.65) % 1;
      const radius = scale * (0.12 + drift * (0.62 - amount * 0.24));
      motesPositions.setXYZ(i, Math.cos(angle) * radius, Math.sin(i * 3.13) * radius, Math.sin(angle) * radius);
    }
    motesPositions.needsUpdate = true;
    sigil.show(wizard.position, bodyRadius * (1.11 + amount * 0.36), 0.12 + amount * 0.09, 0.4 + amount * 0.45);
    pose.set({ cast: amount, open: amount * 0.6, charge: amount });
  }

  return {
    get focusing() { return Boolean(release); },
    get focusAmount() {
      const blend = release ? MathUtils.smoothstep(elapsed, 0, tuning.focusIn) :
        1 - MathUtils.smoothstep(elapsed, 0, tuning.focusOut);
      return tuning.backgroundDim * blend;
    },
    start() {
      elapsed = 0;
      groundY = wizard.position.y;
      for (const pulse of pulses) pulse.hit = false;
      release = controls.acquire('story');
      playerWasVisible = player.root.visible;
      player.root.visible = false;
      const angle = wizard.rotation.y + 0.28;
      const scale = wizard.scale.x;
      const distance = scale * Math.max(1.38, 1.04 / viewCamera.aspect);
      lookAt.copy(wizard.position).y += scale * 0.52;
      eye.copy(lookAt).add(offset.set(Math.sin(angle) * distance, scale * 0.11, Math.cos(angle) * distance));
      camera.shot({ eye, lookAt, seconds: reducedMotion ? 0 : tuning.focusIn });
      gather(0, 0);
      audio.play('frog.ult.charge', { position: wizard.position });
    },
    update(dt) {
      const previousElapsed = elapsed;
      elapsed += dt;
      if (release) {
        gather(MathUtils.smoothstep(elapsed, 0, tuning.focusDuration), elapsed);
        if (elapsed >= tuning.focusDuration) {
          leaveFocus();
          elapsed = 0;
        }
        return false;
      }

      const nextPulse = pulses.find(pulse => elapsed < pulse.landingTime);
      const timeToLand = nextPulse ? nextPulse.landingTime - elapsed : Infinity;
      const jumpProgress = 1 - Math.min(timeToLand / jumpDuration, 1);
      wizard.position.y = groundY + Math.sin(Math.PI * jumpProgress) * tuning.jumpHeight;
      if (timeToLand < tuning.warning) {
        const charge = MathUtils.smoothstep(tuning.warning - timeToLand, 0, tuning.warning);
        gather(nextPulse === pulses[0] ? 0.64 + charge * 0.36 : charge, elapsed + tuning.focusDuration);
      } else {
        magic.visible = false;
        sigil.hide();
        const lastPulse = pulses.findLast(pulse => pulse.landingTime <= elapsed)?.landingTime ?? tuning.warning;
        const releaseAmount = 1 - MathUtils.smoothstep(elapsed, lastPulse, lastPulse + 0.21);
        pose.set({ crouch: 0.72 * releaseAmount, open: 0.85 * releaseAmount });
      }

      offset.subVectors(player.position, wizard.position).setY(0);
      const distance = offset.length();
      const grounded = player.position.y - floorHeight(player.position.x, player.position.z) < tuning.jumpClearance;
      for (const pulse of pulses) {
        const takeoff = pulse.landingTime - jumpDuration;
        if (previousElapsed <= takeoff && elapsed > takeoff) {
          audio.play('frog.jump', { position: wizard.position });
        }
        const age = elapsed - pulse.landingTime;
        if (previousElapsed < pulse.landingTime && age >= 0) {
          audio.play('frog.stomp', { position: wizard.position });
        }
        if (age < 0 || age > waveDuration) {
          pulse.ring.hide();
          continue;
        }
        const radius = initialRadius + age * tuning.waveSpeed;
        pulse.ring.show(wizard.position, radius, tuning.waveWidth, 0.92 - 0.58 * (age / waveDuration) ** 2);
        const inner = radius - tuning.waveWidth - tuning.waveSpeed * dt;
        if (!pulse.hit && grounded && distance >= inner && distance <= radius + 0.16) {
          pulse.hit = true;
          strikePlayer(distance > 0.001 ? offset : wizard.getWorldDirection(offset), tuning.impact, tuning.knockback);
        }
      }
      return elapsed >= pulses.at(-1).landingTime + waveDuration + tuning.recovery;
    },
    stop() {
      leaveFocus();
      if (groundY !== undefined) wizard.position.y = groundY;
      groundY = undefined;
      magic.visible = false;
      sigil.hide();
      for (const pulse of pulses) pulse.ring.hide();
      pose.set();
    },
  };
}
