import { floorHeight, ground, pushInside, tiltToFloor, walkRadius } from './surface.js';
import { VOID } from './settings.js';
import {
  CylinderGeometry, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, RingGeometry, SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { createHitFeedback, createPlayerImpact } from './hit-feedback.js';
import { addWizardCombatPose } from '../../shared/actors/wizard.js';

const ATTACKS = [
  { name: 'bounce', windup: 0.72, duration: 1.22, recovery: 0.85,
    impact: { color: 0xc487ff, size: 1.65, pitch: 0.088, yaw: 0.028, seconds: 0.48, frequency: 8 } },
  { name: 'burst', windup: 0.65, duration: 1.25, recovery: 0.72,
    impact: { color: 0xe4baff, size: 1.15, pitch: 0.032, yaw: 0.025, seconds: 0.28, frequency: 12 } },
  { name: 'tongue', windup: 0.62, duration: 0.78, recovery: 0.85,
    impact: { color: 0xffa2c7, size: 0.85, pitch: 0.016, yaw: 0.03, seconds: 0.22, frequency: 10 } },
];
const FINISHER_HP = 10;
const MAX_HEALTH = 300;
const SWORD_DAMAGE = 10;
const ATTACK_KNOCKBACK = 5;
const BODY_RADIUS = 0.96;
const STRIKE_ARC = Math.cos(MathUtils.degToRad(55));

export function createBoss(scene, wizard, player, shadowMap, camera) {
  const tuning = VOID.boss;
  const restingScale = wizard.scale.clone();
  const feedback = createHitFeedback(scene);
  const playerImpact = createPlayerImpact(scene);
  const pose = addWizardCombatPose(wizard);
  const ring = new Mesh(new RingGeometry(0.84, 1, 48).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: 0xa454ed, transparent: true, depthWrite: false }));
  const orb = new Mesh(new SphereGeometry(0.2, 16, 10), new MeshStandardMaterial({ color: 0xd1a5ff, emissive: 0x9935cf, emissiveIntensity: 0.62, roughness: 0.20 }));
  const orbit = new Mesh(new TorusGeometry(0.245, 0.012, 6, 40),
    new MeshBasicMaterial({ color: 0xf3caff, toneMapped: false }));
  orbit.rotation.x = 0.86;
  orb.add(orbit);
  const tongue = new Mesh(new CylinderGeometry(0.11, 0.15, 1, 12).rotateX(Math.PI / 2),
    new MeshBasicMaterial({ color: 0xe461a7 }));
  const shadow = new Mesh(new RingGeometry(0, 1.03, 24).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ map: shadowMap, transparent: true, opacity: 0.66, depthWrite: false }));
  scene.add(ring, orb, tongue, shadow);

  const from = new Vector3();
  const target = new Vector3();
  const forward = new Vector3(0, 0, 1);
  const direction = new Vector3();
  const offset = new Vector3();
  let phase = 'waiting';
  let elapsed = 0;
  let attackIndex = 0;
  let health = MAX_HEALTH;
  let lastSwing;
  let hitTime = 0;
  const hitDuration = 0.29;
  let hitPlayer = false;
  let stride = 0;
  let untilTeleport = tuning.teleportInterval;
  const landing = new Vector3();
  const ringVertices = ring.geometry.attributes.position;
  const unitRing = ringVertices.clone();
  ring.frustumCulled = false;

  function placeRing(center, radius, opacity) {
    ring.position.copy(center);
    for (let i = 0; i < ringVertices.count; i++) {
      const x = radius * unitRing.getX(i), z = radius * unitRing.getZ(i);
      ringVertices.setXYZ(i, x, floorHeight(center.x + x, center.z + z) - center.y + 0.035, z);
    }
    ringVertices.needsUpdate = true;
    ring.material.opacity = opacity;
    ring.visible = true;
  }

  function pursue(dt, track) {
    if (track) aim();
    offset.subVectors(player.position, wizard.position).setY(0);
    const step = Math.min(tuning.chaseSpeed * dt, Math.max(0, offset.length() - BODY_RADIUS - 0.12));
    stride += step * 4.5;
    wizard.position.addScaledVector(offset.normalize(), step);
    ground(wizard.position);
  }

  function startTeleport() {
    const angle = Math.random() * Math.PI * 2;
    const radius = walkRadius * (0.35 + 0.45 * Math.random());
    landing.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    // Choose the opposite side if this point crowds either actor.
    if (Math.hypot(landing.x - wizard.position.x, landing.z - wizard.position.z) < radius * 0.8 ||
        Math.hypot(landing.x - player.position.x, landing.z - player.position.z) < BODY_RADIUS * 2) landing.negate();
    ground(landing);
    enter('teleport');
  }

  function teleport() {
    const t = Math.min(1, elapsed / tuning.teleportDuration);
    const size = MathUtils.smoothstep(Math.abs(2 * t - 1), 0, 1);
    wizard.scale.copy(restingScale).multiplyScalar(0.05 + 0.95 * size);
    placeRing(landing, 0.65 + t * 0.65, 0.95 - t * 0.55);
    if (t >= 0.5) wizard.position.copy(landing);
    aim();
    if (t < 1) return;
    hideAttacks();
    untilTeleport = tuning.teleportInterval;
    enter('windup');
  }

  function hideAttacks() {
    ring.visible = orb.visible = tongue.visible = false;
  }
  hideAttacks();
  ground(shadow.position.copy(wizard.position)).y += 0.022;
  pose.set();

  function enter(next) {
    phase = next;
    elapsed = 0;
  }

  function aim() {
    offset.subVectors(player.position, wizard.position).setY(0);
    if (offset.lengthSq() > 0.001) {
      forward.copy(offset).normalize();
      wizard.rotation.y = Math.atan2(forward.x, forward.z);
    }
  }

  function strikePlayer(push, impact) {
    if (hitPlayer) return;
    hitPlayer = true;
    player.knockback(push, ATTACK_KNOCKBACK);
    playerImpact.show(player.position, impact);
    camera.shake(impact);
  }

  function windup(attack) {
    aim();
    const amount = MathUtils.smoothstep(elapsed, 0, attack.windup);
    if (attack.name === 'bounce') pose.set({ crouch: amount });
    if (attack.name === 'burst') {
      pose.set({ cast: amount });
      pose.hand.getWorldPosition(orb.position);
      orb.position.y += 0.22;
      orb.scale.setScalar(0.3 + amount * 0.85);
      orb.visible = true;
    }
    if (attack.name === 'tongue') pose.set({ open: amount });
    if (elapsed < attack.windup) return;

    hitPlayer = false;
    from.copy(wizard.position);
    ground(target.copy(player.position).lerp(from, 0.15));
    if (attack.name === 'burst') {
      from.copy(orb.position);
      direction.subVectors(player.position, from);
      direction.y += 0.55;
      direction.normalize();
    }
    enter('attack');
  }

  function attackMove(attack) {
    if (attack.name === 'bounce') {
      const landTime = 0.56;
      const jump = Math.min(elapsed / landTime, 1);
      wizard.position.lerpVectors(from, target, jump);
      ground(wizard.position).y += Math.sin(jump * Math.PI) * 1.75;
      const wave = Math.max(0, (elapsed - landTime) / (attack.duration - landTime));
      pose.set({ crouch: jump === 1 ? 0.8 * Math.max(0, 1 - wave * 4) : 0 });
      if (elapsed >= landTime) {
        const radius = 0.6 + wave * 2.8;
        placeRing(target, radius, Math.max(0, 1 - wave * 0.78));
        offset.subVectors(player.position, target).setY(0);
        if (player.position.y - floorHeight(player.position.x, player.position.z) < 0.25 && Math.abs(offset.length() - radius) <= 0.52) {
          strikePlayer(offset.lengthSq() > 0.001 ? offset : forward, attack.impact);
        }
      }
    } else if (attack.name === 'burst') {
      pose.set({ cast: 1 - MathUtils.smoothstep(elapsed, 0, 0.45) });
      orb.position.copy(from).addScaledVector(direction, elapsed * 7.8);
      offset.subVectors(player.position, orb.position);
      offset.y += 0.55;
      if (offset.lengthSq() < 0.5 ** 2) {
        strikePlayer(direction, attack.impact);
        orb.visible = false;
      }
    } else {
      pose.set({ open: 1 });
      const length = 3.15 * Math.min(elapsed / 0.14, 1, Math.max(0, (attack.duration - elapsed) / 0.22));
      pose.mouth.getWorldPosition(tongue.position);
      offset.subVectors(player.position, tongue.position).setY(0);
      const along = offset.dot(forward);
      if (player.position.y - wizard.position.y < 0.74 && along >= 0 && along <= length + 0.18 &&
          offset.addScaledVector(forward, -along).lengthSq() < 0.39 ** 2) strikePlayer(forward, attack.impact);
      tongue.position.addScaledVector(forward, length / 2);
      tongue.rotation.y = wizard.rotation.y;
      tongue.scale.z = length;
      tongue.visible = length > 0;
    }

    if (elapsed >= attack.duration) {
      hideAttacks();
      ground(wizard.position);
      enter('recovery');
    }
  }

  function resolveContact() {
    const strike = player.strikeWindow();
    const height = player.position.y - wizard.position.y;
    offset.subVectors(wizard.position, player.position).setY(0);
    const distance = offset.length();
    if (strike.active && strike.swingId !== lastSwing && height >= -0.65 && height < 1.15 &&
        distance <= 1.5 && strike.forward.dot(offset) >= STRIKE_ARC * distance) {
      lastSwing = strike.swingId;
      health = Math.max(FINISHER_HP, health - SWORD_DAMAGE);
      hitTime = hitDuration;
      feedback.show(wizard.position, 0.75, strike.forward, 1.45);
    }
    if (height > -0.8 && height < 0.95 && distance < BODY_RADIUS) {
      if (distance > 0.001) offset.multiplyScalar(-1 / distance);
      else offset.copy(forward);
      pushInside(player.position, offset, BODY_RADIUS - distance);
    }
  }

  return {
    maxHealth: MAX_HEALTH,
    updateFeedback(dt) {
      feedback.update(dt);
      playerImpact.update(dt);
      hitTime = Math.max(0, hitTime - dt);
    },
    animate(time, fallen, viewCamera) {
      playerImpact.face(viewCamera);
      if (orb.visible) orbit.rotation.y = time * 4;
      const waddle = phase === 'windup' || phase === 'recovery' ? Math.sin(stride) : 0;
      pose.animate(time, (hitTime / hitDuration) ** 2, fallen, waddle);
      ground(shadow.position.copy(wizard.position)).y += 0.022;
      tiltToFloor(shadow, wizard.position.x, wizard.position.z);
      const height = Math.max(0, wizard.position.y - shadow.position.y);
      shadow.scale.setScalar(1 + height * 0.16);
      shadow.material.opacity = 0.66 / (1 + height * 0.7);
    },
    get health() { return health; },
    get finisherReady() { return phase === 'ready'; },
    stageFinisher() {
      ground(wizard.position.set(0, 0, 1.6));
      health = FINISHER_HP;
      pose.set({ crouch: 0.35 });
      enter('ready');
    },
    start() {
      from.copy(wizard.position);
      ground(target.set(0, 0, -1.8));
      enter('approach');
    },
    update(dt, ultimate) {
      if (phase === 'ready') {
        if (!ultimate) return false;
        enter('finisher');
        pose.set();
        return true;
      }
      elapsed += dt;
      untilTeleport -= dt;
      const attack = ATTACKS[attackIndex];
      if (phase === 'approach') {
        aim();
        const amount = MathUtils.smoothstep(elapsed, 0, 0.95);
        wizard.position.lerpVectors(from, target, amount);
        ground(wizard.position).y += Math.abs(Math.sin(amount * Math.PI * 3)) * 0.15;
        if (elapsed >= 0.95) enter('windup');
      } else if (phase === 'teleport') {
        teleport();
      } else {
        pose.set();
        if (phase !== 'attack' || attack.name !== 'bounce') {
          pursue(dt, phase !== 'attack' || attack.name !== 'tongue');
        }
        if (phase === 'windup') windup(attack);
        else if (phase === 'attack') attackMove(attack);
        else if (phase === 'recovery' && elapsed >= attack.recovery) {
          attackIndex = (attackIndex + 1) % ATTACKS.length;
          if (untilTeleport <= 0) startTeleport();
          else enter('windup');
        }
      }
      if (phase !== 'teleport') resolveContact();
      if (health === FINISHER_HP) {
        enter('ready');
        hideAttacks();
        ground(wizard.position);
        pose.set({ crouch: 0.35 });
      }
      return false;
    },
  };
}
