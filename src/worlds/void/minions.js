import {
  BoxGeometry, BufferGeometry, CircleGeometry, Group, LineBasicMaterial, LineSegments,
  MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createHitFeedback, createPlayerImpact } from './hit-feedback.js';
import { SWORD_ARC_COSINE, VOID } from './settings.js';
import { floorHeight, ground, pushInside, tiltToFloor, walkRadius } from './surface.js';

const DISSOLVE_TIME = 0.32;
const HOVER_HEIGHT = 0.61;
const CUBE_HALF_HEIGHT = 0.32;
const PLAYER_HEIGHT = 0.9;
function createRuneGeometry() {
  const outline = [
    [0, 0.16], [0.13, 0.03], [0.13, -0.03], [0, -0.16],
    [0, -0.16], [-0.13, -0.03], [-0.13, 0.03], [0, 0.16],
  ];
  const axes = [new Vector3(0, 1, 0), new Vector3(1, 0, 0)];
  const faces = [[0, 0], [0, Math.PI / 2], [0, Math.PI], [0, -Math.PI / 2],
    [1, Math.PI / 2], [1, -Math.PI / 2]];
  return new BufferGeometry().setFromPoints(faces.flatMap(([axis, angle]) =>
    outline.map(([x, y]) => new Vector3(x, y, 0.252).applyAxisAngle(axes[axis], angle)),
  ));
}

export function createMinions(scene, keepInside, shadowMap, camera, audio) {
  const tuning = VOID.minions;
  const impact = createPlayerImpact(scene);
  const core = new MeshBasicMaterial({ color: 0xb572ff });
  const shadowMaterial = new MeshBasicMaterial({ map: shadowMap, transparent: true, opacity: 0.46, depthWrite: false });
  const box = new RoundedBoxGeometry(0.5, 0.5, 0.5, 1, 0.028);
  const runeGeometry = createRuneGeometry();
  const sliver = new BoxGeometry(0.08, 0.32, 0.07);
  const shadowGeometry = new CircleGeometry(0.48, 24).rotateX(-Math.PI / 2);
  const idleViolet = 0x9b57e2;
  const brightViolet = 0xf6b7ff;
  let impactCooldown = 0;

  function strikePlayer(player, direction) {
    if (impactCooldown > 0) return;
    impactCooldown = tuning.impactCooldown;
    audio.play('shared.player.hit', { position: player.position });
    player.knockback(direction, tuning.knockback);
    impact.show(player.position, tuning.impact);
    camera.shake(tuning.impact);
  }

  function createCube(x, z, index) {
    const root = new Group();
    const cube = new Mesh(box, new MeshStandardMaterial({
      color: 0x332543, roughness: 0.4, metalness: 0.14, emissive: 0xe9caff, emissiveIntensity: 0,
    }));
    const runes = new LineSegments(runeGeometry, new LineBasicMaterial({ color: idleViolet }));
    cube.add(runes);
    const feedback = createHitFeedback(scene);
    cube.rotation.set(0.2, index, 0.2);
    const shadow = new Mesh(shadowGeometry, shadowMaterial);
    shadow.position.y = 0.014;
    const pieces = Array.from({ length: 3 }, () => {
      const piece = new Mesh(sliver, core);
      piece.visible = false;
      return piece;
    });
    ground(root.position.set(x, 0, z));
    cube.position.y = HOVER_HEIGHT;
    root.add(shadow, cube, ...pieces);
    scene.add(root);

    const recoil = new Vector3();
    const from = new Vector3();
    const target = new Vector3();
    const direction = new Vector3();
    const offset = new Vector3();
    const previous = new Vector3();
    const step = new Vector3();
    let delay = 0;
    let dissolve = 0;
    let age = index;
    let hits = 0;
    let lastSwingId;
    let hitTime = 0;
    let launched = false;
    let madeContact = false;

    function aim(point) {
      from.copy(root.position);
      offset.subVectors(point, from).setY(0);
      if (offset.lengthSq() > 0.001) direction.copy(offset).normalize();
      target.copy(point).addScaledVector(direction, tuning.overshoot);
      keepInside(target);
      launched = true;
      madeContact = false;
    }

    function sweptContact(player) {
      step.subVectors(root.position, previous).setY(0);
      offset.subVectors(player.position, previous).setY(0);
      const fraction = MathUtils.clamp(offset.dot(step) / (step.lengthSq() || 1), 0, 1);
      offset.addScaledVector(step, -fraction);
      const x = previous.x + step.x * fraction;
      const z = previous.z + step.z * fraction;
      const height = player.position.y - floorHeight(x, z);
      return offset.lengthSq() <= tuning.contactRadius ** 2 && height < cube.position.y + CUBE_HALF_HEIGHT &&
        height + PLAYER_HEIGHT > cube.position.y - CUBE_HALF_HEIGHT;
    }

    function update(dt, player, strike, phase, elapsed, aimPoint) {
      feedback.update(dt);
      if (hits === tuning.hitsToDefeat) {
        dissolve += dt;
        const amount = Math.min(dissolve / DISSOLVE_TIME, 1);
        for (const [i, piece] of pieces.entries()) {
          const angle = i * Math.PI * 2 / pieces.length;
          piece.position.set(Math.cos(angle) * amount * 0.42, HOVER_HEIGHT + amount * 0.24, Math.sin(angle) * amount * 0.42);
          piece.rotation.set(angle + amount * 2, 0, amount * 2);
          piece.scale.setScalar(1 - amount);
          piece.visible = amount < 1;
        }
        return;
      }

      age += dt;
      previous.copy(root.position);
      const chargeAge = elapsed - delay;
      const charging = phase === 'charge' && chargeAge >= 0 && chargeAge - dt < tuning.chargeDuration;
      const windingUp = phase === 'telegraph' || (phase === 'charge' && chargeAge < 0);
      if (phase === 'formation') {
        const progress = Math.min(elapsed / tuning.formationTime, 1);
        root.position.lerpVectors(from, target, 1 - (1 - progress) ** 3);
      } else if (charging) {
        if (!launched) aim(aimPoint);
        const progress = Math.min(chargeAge / tuning.chargeDuration, 1);
        root.position.lerpVectors(from, target, MathUtils.smoothstep(progress, 0, 1));
      }

      ground(root.position);
      tiltToFloor(shadow, root.position.x, root.position.z);
      const playerHeight = player.position.y - root.position.y;
      cube.position.y = HOVER_HEIGHT + Math.sin(age * 4) * (charging ? 0.012 : 0.06);
      cube.rotation.x += dt * (hitTime > 0.16 ? 0 : 0.85);
      cube.rotation.y += dt * (windingUp ? 19 : charging ? 9 : 1.25);
      hitTime = Math.max(0, hitTime - dt);
      cube.material.emissiveIntensity = hitTime * 12 + (charging ? 0.52 : 0);
      const kick = hitTime / 0.22;
      cube.position.x = recoil.x * kick * 0.21;
      cube.position.z = recoil.z * kick * 0.21;
      cube.scale.set(1 + kick*0.22, 1 - kick*0.18, 1 + kick*0.12);
      runes.material.color.setHex(hitTime > 0 || windingUp || charging ? brightViolet : idleViolet);

      offset.subVectors(root.position, player.position).setY(0);
      const distance = offset.length();
      const withinHeight = Math.abs(playerHeight + 0.48 - cube.position.y) <= 0.54;
      if (strike.active && lastSwingId !== strike.swingId && withinHeight &&
          distance <= VOID.sword.minionReach && strike.forward.dot(offset) >= SWORD_ARC_COSINE * distance) {
        lastSwingId = strike.swingId;
        hits++;
        audio.play('minions.hit', { position: root.position });
        hitTime = 0.22;
        recoil.copy(strike.forward);
        feedback.show(root.position, cube.position.y, strike.forward, hits === tuning.hitsToDefeat ? 1.25 : 0.95);
        if (hits === tuning.hitsToDefeat) {
          cube.visible = false;
          shadow.visible = false;
          return;
        }
      }

      if (charging) {
        if (!madeContact && sweptContact(player)) {
          madeContact = true;
          strikePlayer(player, direction);
        }
        return;
      }
      const bodyOverlap = playerHeight < cube.position.y + CUBE_HALF_HEIGHT &&
        playerHeight + PLAYER_HEIGHT > cube.position.y - CUBE_HALF_HEIGHT;
      if (bodyOverlap && distance <= tuning.contactRadius) {
        if (distance > 0) offset.multiplyScalar(-1 / distance);
        else offset.copy(strike.forward).negate();
        pushInside(player.position, offset, tuning.contactRadius - distance);
      }
    }

    return {
      position: root.position,
      get defeated() { return hits === tuning.hitsToDefeat; },
      moveToSlot(center, radius, angle, startDelay) {
        from.copy(root.position);
        direction.set(-Math.sin(angle), 0, -Math.cos(angle));
        target.copy(center).addScaledVector(direction, -radius);
        delay = startDelay;
        launched = false;
      },
      update,
    };
  }

  const cubes = tuning.spawnPositions.map(([x, z], i) => createCube(x, z, i));
  const center = new Vector3();
  const aimPoint = new Vector3();
  let phase = 'recovery';
  let elapsed = tuning.recovery;
  let round = 0;
  let volleyDuration = 0;

  function enter(next) {
    phase = next;
    elapsed = 0;
  }

  function formUp(alive, point) {
    const pattern = tuning.patterns[round % tuning.patterns.length];
    const radius = alive.length === 1 ? tuning.soloFormationRadius : tuning.formationRadius;
    center.copy(point).setY(0);
    if (center.length() > walkRadius - radius) center.setLength(walkRadius - radius);
    const angleOf = cube => {
      const angle = Math.atan2(cube.position.x - center.x, cube.position.z - center.z);
      return MathUtils.euclideanModulo(angle - round * tuning.formationTurn, Math.PI * 2);
    };
    alive.sort((a, b) => angleOf(a) - angleOf(b));
    volleyDuration = tuning.chargeDuration;
    for (const [index, cube] of alive.entries()) {
      const angle = round * tuning.formationTurn + index * Math.PI * 2 / alive.length;
      let beat = 0;
      if (pattern.order === 'pincer') beat = index % Math.ceil(alive.length / 2);
      if (pattern.order === 'sweep') beat = (alive.length - index) % alive.length;
      const delay = beat * pattern.stagger;
      cube.moveToSlot(center, radius, angle, delay);
      volleyDuration = Math.max(volleyDuration, tuning.chargeDuration + delay);
    }
    round++;
    enter('formation');
    audio.play('minions.spread');
  }

  return {
    update(dt, player) {
      elapsed += dt;
      impactCooldown = Math.max(0, impactCooldown - dt);
      impact.update(dt);
      if (phase === 'recovery' && elapsed >= tuning.recovery) {
        const alive = cubes.filter(cube => !cube.defeated);
        if (alive.length) formUp(alive, player.position);
      }
      // Cubes launching on the same beat aim at the same point before any contact moves the player.
      if (phase === 'charge') aimPoint.copy(player.position);
      const strike = player.strikeWindow();
      for (const cube of cubes) cube.update(dt, player, strike, phase, elapsed, aimPoint);

      if (phase === 'formation' && elapsed >= tuning.formationTime) {
        enter('telegraph');
        if (cubes.some(cube => !cube.defeated)) audio.play('minions.spin');
      } else if (phase === 'telegraph' && elapsed >= tuning.telegraph) {
        enter('charge');
        if (cubes.some(cube => !cube.defeated)) audio.play('minions.swarm');
      } else if (phase === 'charge' && elapsed >= volleyDuration) enter('recovery');
      return cubes.every(cube => cube.defeated);
    },
    present(viewCamera) { impact.face(viewCamera); },
  };
}
