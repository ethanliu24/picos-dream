import { ground, pushInside, tiltToFloor } from './surface.js';
import {
  BoxGeometry, BufferGeometry, CircleGeometry, Group, LineBasicMaterial, LineSegments,
  MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createHitFeedback } from './hit-feedback.js';

const TELEGRAPH_TIME = 0.5;
const RECOVER_TIME = 0.85;
const DISSOLVE_TIME = 0.32;
const HOVER_HEIGHT = 0.61;
const STRIKE_REACH = 1.5;
const STRIKE_ARC = Math.cos(MathUtils.degToRad(55));
const CONTACT_RADIUS = 0.58;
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

export function createMinions(scene, keepInside, shadowMap) {
  const core = new MeshBasicMaterial({ color: 0xb572ff });
  const shadowMaterial = new MeshBasicMaterial({ map: shadowMap, transparent: true, opacity: 0.46, depthWrite: false });
  const box = new RoundedBoxGeometry(0.5, 0.5, 0.5, 1, 0.028);
  const runeGeometry = createRuneGeometry();
  const sliver = new BoxGeometry(0.08, 0.32, 0.07);
  const shadowGeometry = new CircleGeometry(0.48, 24).rotateX(-Math.PI / 2);
  const idleViolet = 0x9b57e2;
  const brightViolet = 0xf6b7ff;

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
    const home = root.position.clone();
    const from = new Vector3();
    const target = new Vector3();
    const direction = new Vector3();
    const offset = new Vector3();
    let phase = 'hover';
    let time = 0;
    let hoverTime = 1.3 + index * 0.55;
    let chargeTime = 0;
    let age = index;
    let hits = 0;
    let lastSwingId;
    let hitTime = 0;
    let madeContact = false;

    function start(next) {
      phase = next;
      time = 0;
    }

    function update(dt, player, strike) {
      feedback.update(dt);
      time += dt;
      if (phase === 'defeated') {
        const amount = Math.min(time / DISSOLVE_TIME, 1);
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
      if (phase === 'hover') {
        cube.position.y = HOVER_HEIGHT + Math.sin(age * 4) * 0.06;
        if (time >= hoverTime) start('telegraph');
      } else if (phase === 'telegraph' && time >= TELEGRAPH_TIME) {
        from.copy(root.position);
        ground(target.copy(player.position));
        direction.subVectors(target, from).setY(0);
        chargeTime = MathUtils.clamp(direction.length() / 11, 0.27, 0.85);
        if (direction.lengthSq() === 0) direction.set(0, 0, 1);
        direction.normalize();
        madeContact = false;
        start('charge');
      } else if (phase === 'charge') {
        root.position.lerpVectors(from, target, Math.min(time / chargeTime, 1));
      } else if (phase === 'recover') {
        root.position.lerpVectors(from, target, MathUtils.smoothstep(time, 0, RECOVER_TIME));
        if (time >= RECOVER_TIME) {
          hoverTime = 1.45 + index * 0.32;
          start('hover');
        }
      }

      ground(root.position);
      tiltToFloor(shadow, root.position.x, root.position.z);
      const playerHeight = player.position.y - root.position.y;
      const windingUp = phase === 'telegraph';
      cube.rotation.x += dt * (hitTime > 0.16 ? 0 : 0.85);
      cube.rotation.y += dt * (windingUp ? 14 : phase === 'charge' ? 6 : 1.25);
      hitTime = Math.max(0, hitTime - dt);
      cube.material.emissiveIntensity = hitTime * 12;
      const kick = hitTime / 0.22;
      cube.position.x = recoil.x * kick * 0.21;
      cube.position.z = recoil.z * kick * 0.21;
      cube.scale.set(1 + kick*0.22, 1 - kick*0.18, 1 + kick*0.12);
      runes.material.color.setHex(hitTime > 0 || windingUp ? brightViolet : idleViolet);

      offset.subVectors(root.position, player.position).setY(0);
      const distance = offset.length();
      const withinHeight = Math.abs(playerHeight + 0.48 - cube.position.y) <= 0.54;
      if (strike.active && lastSwingId !== strike.swingId && withinHeight &&
          distance <= STRIKE_REACH && strike.forward.dot(offset) >= STRIKE_ARC * distance) {
        lastSwingId = strike.swingId;
        hits++;
        hitTime = 0.22;
        recoil.copy(strike.forward);
        feedback.show(root.position, cube.position.y, strike.forward, hits === 3 ? 1.25 : 0.95);
        if (hits === 3) {
          cube.visible = false;
          shadow.visible = false;
          start('defeated');
          return;
        }
      }

      const bodyOverlap = playerHeight < cube.position.y + CUBE_HALF_HEIGHT &&
        playerHeight + PLAYER_HEIGHT > cube.position.y - CUBE_HALF_HEIGHT;
      if (bodyOverlap && distance <= CONTACT_RADIUS) {
        if (distance > 0) offset.multiplyScalar(-1 / distance);
        else offset.copy(strike.forward).negate();
        pushInside(player.position, offset, CONTACT_RADIUS - distance);
        if (phase === 'charge' && !madeContact) {
          madeContact = true;
          player.knockback(direction, 0.7);
        }
      }
      if (phase === 'charge' && time >= chargeTime) {
        from.copy(root.position);
        target.copy(from).addScaledVector(direction, -1.12).lerp(home, 0.25);
        keepInside(target);
        start('recover');
      }
    }

    return { update, get defeated() { return phase === 'defeated'; } };
  }

  const positions = [
    [0, 1.75], [-2.8, 1], [2.8, 1], [-4, -1.5], [4, -1.5],
    [-2.4, -3.8], [2.4, -3.8], [0, -2.2],
  ];
  const cubes = positions.map(([x, z], i) => createCube(x, z, i));
  return {
    update(dt, player) {
      const strike = player.strikeWindow();
      for (const cube of cubes) cube.update(dt, player, strike);
      return cubes.every(cube => cube.defeated);
    },
  };
}
