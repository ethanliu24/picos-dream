import {
  ConeGeometry, DoubleSide, Group, MathUtils, Mesh, MeshBasicMaterial, Shape, ShapeGeometry,
  SphereGeometry, Vector3,
} from 'three';
import { createRandom } from '../../shared/helpers/random.js';
import { CAVE } from './settings.js';
import { constrainToCave, floorHeight } from './terrain.js';

const MAX_BATS = 15;
const PASS_SECONDS = 5.4;
const PASS_REACH = 17;
const SPAWN_DISTANCE = 6;
const CRUISE_HEIGHT = 3.15;
const FLOOR_CLEARANCE = 2.7;
const TAU = Math.PI * 2;

function softenFog(shader) {
  shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>', `
    #include <fog_vertex>
    #ifdef USE_FOG
      vFogDepth *= 0.7;
    #endif
  `);
}

function createWing() {
  const outline = new Shape();
  outline.moveTo(0, 0.13);
  outline.quadraticCurveTo(0.26, 0.32, 0.36, 0.24);
  outline.quadraticCurveTo(0.53, 0.21, 0.77, -0.04);
  outline.quadraticCurveTo(0.57, 0.02, 0.48, -0.21);
  outline.quadraticCurveTo(0.37, -0.10, 0.27, -0.26);
  outline.quadraticCurveTo(0.17, -0.16, 0, -0.17);
  outline.closePath();
  return new ShapeGeometry(outline, 4).rotateX(Math.PI / 2);
}

export function createBatSwarm(scene, masonry) {
  const random = createRandom(CAVE.seed + 31);
  const swarm = new Group();
  swarm.name = 'Cavern bat swarm';
  swarm.visible = false;
  scene.add(swarm);

  const wingGeometry = createWing();
  const bodyGeometry = new SphereGeometry(1, 8, 6).scale(0.105, 0.115, 0.26);
  const earGeometry = new ConeGeometry(0.064, 0.18, 4);
  const membrane = new MeshBasicMaterial({ color: 0x1c1725, side: DoubleSide });
  const fur = new MeshBasicMaterial({ color: 0x24202c });
  membrane.onBeforeCompile = softenFog;
  fur.onBeforeCompile = softenFog;
  const bats = Array.from({ length: MAX_BATS }, () => {
    const root = new Group();
    const left = new Mesh(wingGeometry, membrane);
    const right = new Mesh(wingGeometry, membrane);
    left.position.x = -0.07;
    left.scale.x = -1;
    right.position.x = 0.07;
    root.add(left, right, new Mesh(bodyGeometry, fur));
    for (const side of [-1, 1]) {
      const ear = new Mesh(earGeometry, fur);
      ear.position.set(side * 0.061, 0.125, 0.15);
      ear.rotation.z = -side * 0.25;
      root.add(ear);
    }
    swarm.add(root);
    return { root, left, right };
  });

  const center = new Vector3();
  const target = new Vector3();
  let wait = 1.2;
  let age = 0;
  let heading;
  let turn;
  let altitude;

  function launch(position, yaw) {
    age = PASS_SECONDS * (PASS_REACH - SPAWN_DISTANCE) / (2 * PASS_REACH);
    wait = random(8, 13);
    target.copy(position);
    altitude = position.y + CRUISE_HEIGHT;
    turn = random() < 0.5 ? -1 : 1;
    heading = yaw + turn * random(0.72, 1.04);
    const count = Math.floor(random(11, MAX_BATS + 1));
    for (const [index, bat] of bats.entries()) {
      bat.root.visible = index < count;
      bat.root.scale.setScalar(random(0.68, 1.03));
      bat.angle = index * 2.4 + random(-0.4, 0.4);
      bat.radius = random(0.5, 2.25);
      bat.trail = random(-2.8, 2.8);
      bat.height = random(-0.4, 0.4);
      bat.wingPhase = random(0, TAU);
      bat.wingSpeed = random(4, 6.5) * TAU;
    }
    swarm.visible = true;
  }

  return function update(dt, position, yaw, enabled) {
    if (!enabled) {
      swarm.visible = false;
      return;
    }
    if (!swarm.visible) {
      wait -= dt;
      if (wait > 0) return;
      launch(position, yaw);
    }
    age += dt;
    if (age >= PASS_SECONDS) {
      swarm.visible = false;
      return;
    }

    const progress = age / PASS_SECONDS;
    const along = (2 * progress - 1) * PASS_REACH;
    const curve = turn * 2.5 * Math.sin(progress * TAU);
    const forwardX = Math.sin(heading), forwardZ = Math.cos(heading);
    center.set(target.x + forwardX * along + forwardZ * curve, 0,
      target.z + forwardZ * along - forwardX * curve);
    constrainToCave(center);
    const tangent = heading + Math.atan(turn * 2.5 * TAU * Math.cos(progress * TAU) / (2 * PASS_REACH));
    const spread = 0.8 + 0.25 * Math.sin(progress * Math.PI);
    let totalHeight = 0;
    let visibleCount = 0;
    for (const bat of bats) {
      if (!bat.root.visible) continue;
      const eddy = bat.angle + 2.7 * age;
      const lateral = spread * bat.radius * Math.cos(eddy);
      const trailing = bat.trail + 0.55 * Math.sin(eddy * 1.3);
      const x = center.x + lateral * forwardZ + trailing * forwardX;
      const z = center.z - lateral * forwardX + trailing * forwardZ;
      const nearWall = (1 - MathUtils.smoothstep(Math.abs(x - masonry.x), masonry.halfX, masonry.halfX + 3))
        * (1 - MathUtils.smoothstep(Math.abs(z - masonry.z), masonry.halfZ, masonry.halfZ + 4));
      const cruise = Math.max(altitude, floorHeight(x, z) + FLOOR_CLEARANCE);
      const clearance = nearWall * Math.max(0, masonry.height + 1.8 - cruise);
      const y = cruise + clearance + bat.height + 0.42 * Math.sin(eddy) + 0.2 * Math.sin(progress * TAU);
      totalHeight += y;
      visibleCount++;
      const flap = 0.82 * Math.sin(age * bat.wingSpeed + bat.wingPhase);
      bat.root.position.set(x, y, z);
      bat.root.rotation.set(-0.12 * Math.cos(eddy), tangent - 0.28 * Math.sin(eddy), 0.23 * Math.cos(eddy), 'YXZ');
      bat.left.rotation.z = -flap;
      bat.right.rotation.z = flap;
    }
    center.y = totalHeight / visibleCount;
    return center;
  };
}
