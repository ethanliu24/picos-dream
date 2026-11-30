import {
  CylinderGeometry, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, RingGeometry, SphereGeometry,
  TorusGeometry, Vector3,
} from 'three';
import { addWizardCombatPose } from '../../shared/actors/wizard.js';
import { createHitFeedback, createPlayerImpact } from './hit-feedback.js';
import { SWORD_ARC_COSINE, VOID } from './settings.js';
import { createShockRing } from './shock-ring.js';
import { floorHeight, ground, pushInside, tiltToFloor, walkRadius } from './surface.js';
import { createWizardUltimate } from './ultimate.js';

const UP = new Vector3(0, 1, 0);

export function createBoss(scene, wizard, ctx, shadowMap) {
  const { player, camera, audio } = ctx;
  const tuning = VOID.boss;
  const restingScale = wizard.scale.x;
  const bodyRadius = tuning.bodyRadius * restingScale;
  const feedback = createHitFeedback(scene);
  const playerImpact = createPlayerImpact(scene);
  const pose = addWizardCombatPose(wizard);
  const ultimate = createWizardUltimate(scene, wizard, pose, ctx, tuning.ultimate, bodyRadius, strikePlayer);
  const bounceRing = createShockRing(scene, 0xbb67fa);
  const blinkFrom = createShockRing(scene, 0xb577ff);
  const blinkTo = createShockRing(scene, 0xedbbff);
  const orb = new Mesh(new SphereGeometry(0.2, 16, 10),
    new MeshStandardMaterial({ color: 0xd1a5ff, emissive: 0x9935cf, emissiveIntensity: 0.62, roughness: 0.20 }));
  const orbit = new Mesh(new TorusGeometry(0.245, 0.012, 6, 40),
    new MeshBasicMaterial({ color: 0xf3caff, toneMapped: false }));
  orbit.rotation.x = 0.86;
  orb.add(orbit);
  const tongue = new Mesh(new CylinderGeometry(0.11, 0.15, 1, 12),
    new MeshBasicMaterial({ color: 0xe461a7 }));
  const shadow = new Mesh(new RingGeometry(0, 1.03, 24).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ map: shadowMap, transparent: true, opacity: 0.66, depthWrite: false }));
  scene.add(orb, tongue, shadow);

  const from = new Vector3();
  const target = new Vector3();
  const forward = new Vector3(0, 0, 1);
  const direction = new Vector3();
  const offset = new Vector3();
  const contact = new Vector3();
  let phase = 'waiting';
  let elapsed = 0;
  let attackIndex = 0;
  let health = tuning.maxHealth;
  let lastSwing;
  let hitTime = 0;
  const hitDuration = 0.23;
  let hitPlayer = false;
  let stride = 0;
  let chaseSpeed = 0;
  let untilTeleport = tuning.teleportInterval;
  let untilUltimate = tuning.ultimate.firstDelay;
  let teleportToUltimate = false;

  function groundBoss(point) {
    const limit = walkRadius - bodyRadius * 0.8;
    const distance = Math.hypot(point.x, point.z);
    if (distance > limit) point.multiplyScalar(limit / distance);
    return ground(point);
  }

  function pursue(dt, speed) {
    chaseSpeed = Math.min(speed, chaseSpeed + tuning.chaseAcceleration * dt);
    const gap = Math.max(0, offset.subVectors(player.position, wizard.position).setY(0).length() - bodyRadius - 0.18);
    const step = Math.min(chaseSpeed * dt, gap);
    stride += step * 4.5;
    wizard.position.addScaledVector(forward, step);
    groundBoss(wizard.position);
  }

  function startTeleport(toUltimate) {
    teleportToUltimate = toUltimate;
    from.copy(wizard.position);
    if (toUltimate) target.set(0, 0, 0);
    else {
      const angle = Math.random() * Math.PI * 2;
      const radius = (walkRadius - bodyRadius) * (0.45 + 0.48 * Math.random());
      target.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      if (target.distanceToSquared(from) < (radius * 0.75) ** 2 ||
          Math.hypot(target.x - player.position.x, target.z - player.position.z) < bodyRadius * 1.4) target.negate();
    }
    groundBoss(target);
    enter('teleport');
    audio.play('frog.teleport', { position: wizard.position });
  }

  function teleport() {
    const t = Math.min(1, elapsed / tuning.teleportDuration);
    const arrival = Math.min(1, Math.max(0, 2 * t - 1));
    const size = t < 0.5 ? 1 - (2 * t) ** 2 : 1 - (1 - arrival) ** 3;
    wizard.scale.setScalar(restingScale * (0.07 + 0.93 * size));
    if (t < 0.5) blinkFrom.show(from, bodyRadius * (0.75 + t), 0.27, 0.95 - t * 0.6);
    else {
      blinkFrom.hide();
      wizard.position.copy(target);
    }
    blinkTo.show(target, bodyRadius * (0.65 + arrival * 0.55), 0.24, 0.9 * (1 - arrival));
    aim();
    if (t < 1) return;
    hideAttacks();
    untilTeleport = tuning.teleportInterval;
    if (teleportToUltimate) {
      enter('ultimate');
      ultimate.start();
    } else enter('windup');
  }

  function hideAttacks() {
    bounceRing.hide();
    blinkFrom.hide();
    blinkTo.hide();
    orb.visible = tongue.visible = false;
  }
  hideAttacks();
  ground(shadow.position.copy(wizard.position)).y += 0.022;

  function enter(next) {
    phase = next;
    elapsed = 0;
    chaseSpeed = 0;
  }

  function aim() {
    offset.subVectors(player.position, wizard.position).setY(0);
    if (offset.lengthSq() <= 0.001) return;
    forward.copy(offset).normalize();
    wizard.rotation.y = Math.atan2(forward.x, forward.z);
  }

  function strikePlayer(push, impact, knockback = tuning.knockback) {
    audio.play('shared.player.hit', { position: player.position });
    player.knockback(push, knockback);
    playerImpact.show(player.position, impact);
    camera.shake(impact);
  }

  function strikeOnce(push, impact) {
    if (hitPlayer) return;
    hitPlayer = true;
    strikePlayer(push, impact);
  }

  function windup(name, attack) {
    const amount = MathUtils.smoothstep(elapsed, 0, attack.windup);
    if (name === 'bounce') pose.set({ crouch: amount });
    if (name === 'burst') {
      pose.set({ cast: amount });
      pose.hand.getWorldPosition(orb.position);
      orb.position.y += restingScale * 0.09;
      orb.scale.setScalar(0.48 + amount * 1.25);
      orb.visible = true;
    }
    if (name === 'tongue') pose.set({ open: amount });
    if (elapsed < attack.windup) return;

    hitPlayer = false;
    from.copy(wizard.position);
    const distance = Math.hypot(player.position.x - from.x, player.position.z - from.z);
    if (name === 'bounce') {
      groundBoss(target.copy(from).addScaledVector(forward, Math.max(0, distance - attack.landingGap)));
      audio.play('frog.jump', { position: wizard.position });
    } else if (name === 'burst') {
      from.copy(orb.position);
      direction.subVectors(player.position, from);
      direction.y += 0.55;
      direction.normalize();
      audio.play('frog.burst', { position: wizard.position });
    } else audio.play('frog.tongue', { position: wizard.position });
    enter('attack');
  }

  function bounce(attack, time, dt) {
    const jump = Math.min(time / attack.landingTime, 1);
    wizard.position.lerpVectors(from, target, jump * jump);
    ground(wizard.position).y += Math.sin(jump * Math.PI) * attack.jumpHeight;
    const wave = Math.max(0, (time - attack.landingTime) / (attack.duration - attack.landingTime));
    pose.set({ crouch: jump === 1 ? 0.85 * Math.max(0, 1 - wave * 4) : 0 });
    if (time < attack.landingTime) return;
    if (elapsed - dt < attack.landingTime) audio.play('frog.stomp', { position: wizard.position });
    const startRadius = 0.5;
    const radius = MathUtils.lerp(startRadius, attack.waveRadius, wave);
    const inner = radius - attack.waveWidth - (attack.waveRadius - startRadius) * dt / (attack.duration - attack.landingTime);
    bounceRing.show(target, radius, attack.waveWidth, 0.94 - wave * 0.65);
    offset.subVectors(player.position, target).setY(0);
    const distance = offset.length();
    if (distance >= inner && distance <= radius + 0.18 &&
        player.position.y - floorHeight(player.position.x, player.position.z) < 0.3) {
      strikeOnce(distance > 0.001 ? offset : forward, attack.impact);
    }
  }

  function burst(attack, time, dt) {
    pose.set({ cast: 1 - MathUtils.smoothstep(time, 0, attack.followThrough) });
    if (!orb.visible) return;
    const previous = Math.max(0, time - dt);
    const previousDistance = attack.launchSpeed * previous + 0.5 * attack.acceleration * previous ** 2;
    const distance = attack.launchSpeed * time + 0.5 * attack.acceleration * time ** 2;
    orb.position.copy(from).addScaledVector(direction, distance);
    offset.copy(player.position).sub(from).y += 0.55;
    offset.addScaledVector(direction, -MathUtils.clamp(offset.dot(direction), previousDistance, distance));
    if (offset.lengthSq() <= attack.radius ** 2) {
      strikeOnce(direction, attack.impact);
      orb.visible = false;
    }
  }

  function swipe(attack, time) {
    const extension = Math.min(time / attack.extension, 1, Math.max(0, (attack.duration - time) / attack.retraction));
    const length = attack.reach * (1 - (1 - extension) ** 3);
    pose.set({ open: 0.64 + 0.36 * extension });
    pose.mouth.getWorldPosition(tongue.position);
    tongue.position.addScaledVector(forward, restingScale * 0.036);
    direction.copy(forward).y = -attack.drop / attack.reach;
    offset.subVectors(player.position, tongue.position).setY(0);
    const along = offset.dot(forward);
    const tongueHeight = tongue.position.y + direction.y * along - player.position.y;
    const thickness = restingScale * 0.036;
    if (along >= -thickness && along <= length + thickness &&
        offset.addScaledVector(forward, -along).lengthSq() < (thickness + 0.24) ** 2 &&
        tongueHeight >= -thickness && tongueHeight <= 0.95 + thickness) strikeOnce(forward, attack.impact);
    tongue.position.addScaledVector(direction, length / 2);
    tongue.quaternion.setFromUnitVectors(UP, contact.copy(direction).normalize());
    tongue.scale.set(restingScale * 0.44, length * direction.length(), restingScale * 0.44);
    tongue.visible = length > 0;
  }

  function attackMove(name, attack, dt) {
    const time = Math.min(elapsed, attack.duration);
    if (name === 'bounce') bounce(attack, time, dt);
    else if (name === 'burst') burst(attack, time, dt);
    else swipe(attack, time);
    if (elapsed < attack.duration) return;
    hideAttacks();
    groundBoss(wizard.position);
    enter('recovery');
  }

  function resolveContact() {
    const strike = player.strikeWindow();
    const height = player.position.y - wizard.position.y;
    offset.subVectors(wizard.position, player.position).setY(0);
    const distance = offset.length();
    if (strike.active && strike.swingId !== lastSwing && height >= -0.65 && height < restingScale * 0.55 &&
        distance <= bodyRadius + VOID.sword.bossReachFromBody && strike.forward.dot(offset) >= SWORD_ARC_COSINE * distance) {
      lastSwing = strike.swingId;
      health = Math.max(tuning.finisherHealth, health - VOID.sword.bossDamage);
      hitTime = hitDuration;
      contact.copy(wizard.position);
      if (distance > 0.001) contact.addScaledVector(offset, -bodyRadius * 0.78 / distance);
      feedback.show(contact, 0.79, strike.forward, 1.45);
    }
    if (height > -0.60 && height < restingScale * 0.42 && distance < bodyRadius) {
      if (distance > 0.001) offset.multiplyScalar(-1 / distance);
      else offset.copy(forward);
      pushInside(player.position, offset, bodyRadius - distance);
    }
  }

  function ready() {
    ultimate.stop();
    hideAttacks();
    wizard.scale.setScalar(restingScale);
    groundBoss(wizard.position);
    pose.set({ crouch: 0.35 });
    enter('ready');
  }

  return {
    maxHealth: tuning.maxHealth,
    get health() { return health; },
    get finisherReady() { return phase === 'ready'; },
    get focusing() { return ultimate.focusing; },
    get focusAmount() { return phase === 'ultimate' ? ultimate.focusAmount : 0; },
    updateFeedback(dt) {
      feedback.update(dt);
      playerImpact.update(dt);
      hitTime = Math.max(0, hitTime - dt);
    },
    animate(time, fallen, viewCamera) {
      playerImpact.face(viewCamera);
      if (orb.visible) orbit.rotation.y = time * 9;
      const waddle = (phase === 'windup' || phase === 'recovery') && chaseSpeed > 0 ? Math.sin(stride) : 0;
      pose.animate(time, (hitTime / hitDuration) ** 2, fallen, waddle);
      ground(shadow.position.copy(wizard.position)).y += 0.022;
      tiltToFloor(shadow, wizard.position.x, wizard.position.z);
      const height = Math.max(0, wizard.position.y - shadow.position.y);
      shadow.scale.setScalar(wizard.scale.x * 0.53 * (1 + height * 0.16));
      shadow.material.opacity = 0.66 / (1 + height * 0.7);
    },
    stageFinisher() {
      wizard.position.set(0, 0, 1.6);
      health = tuning.finisherHealth;
      ready();
    },
    start() {
      from.copy(wizard.position);
      groundBoss(target.set(0, 0, -1.8));
      enter('approach');
      audio.play('frog.jump', { position: wizard.position });
    },
    finish() {
      ultimate.stop();
      hideAttacks();
      enter('finisher');
      pose.set();
    },
    update(dt) {
      if (phase === 'ready') return;

      elapsed += dt;
      if (phase !== 'ultimate') {
        untilTeleport -= dt;
        untilUltimate -= dt;
      }
      const name = tuning.attackOrder[attackIndex];
      const attack = tuning.attacks[name];
      if (phase === 'approach') {
        aim();
        const progress = Math.min(elapsed / tuning.approachDuration, 1);
        const amount = 1 - (1 - progress) ** 2;
        wizard.position.lerpVectors(from, target, amount);
        ground(wizard.position).y += Math.abs(Math.sin(amount * Math.PI * 3)) * 0.15;
        if (progress === 1) enter('windup');
      } else if (phase === 'teleport') {
        teleport();
        return;
      } else if (phase === 'ultimate') {
        if (ultimate.update(dt)) {
          ultimate.stop();
          untilUltimate = tuning.ultimate.interval;
          enter('windup');
        }
        if (ultimate.focusing) return;
      } else if (phase === 'windup') {
        aim();
        pursue(dt, tuning.chaseSpeed);
        windup(name, attack);
      } else if (phase === 'attack') {
        attackMove(name, attack, dt);
      } else if (phase === 'recovery') {
        pose.set();
        aim();
        pursue(dt, tuning.chaseSpeed * tuning.recoverySpeedFactor);
        if (elapsed >= attack.recovery) {
          attackIndex = (attackIndex + 1) % tuning.attackOrder.length;
          if (untilUltimate <= 0) startTeleport(true);
          else if (untilTeleport <= 0) startTeleport(false);
          else enter('windup');
        }
      }
      resolveContact();
      if (health === tuning.finisherHealth) ready();
    },
    exit() { ultimate.stop(); },
  };
}
