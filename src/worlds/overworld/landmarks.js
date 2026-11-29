import {
  BoxGeometry, CylinderGeometry, Group, InstancedMesh, LatheGeometry, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three';
import { createRandom } from '../../shared/helpers/random.js';
import { OVERWORLD } from './settings.js';
import { floorHeight, islandPoint } from './terrain.js';

function placeLandmark(scene, name, config, soundHeight) {
  const [x, z] = islandPoint(...config.position);
  const root = new Group();
  root.name = name;
  root.position.set(x, floorHeight(x, z), z);
  root.scale.setScalar(config.scale);
  scene.add(root);
  const landmark = { root, radius: config.radius * config.scale };
  if (soundHeight !== undefined) {
    landmark.emitter = root.position.clone().add(new Vector3(0, soundHeight * config.scale, 0));
  }
  return landmark;
}

function addPiece(parent, geometry, material, x, y, z) {
  const piece = new Mesh(geometry, material);
  piece.position.set(x, y, z);
  parent.add(piece);
  return piece;
}

function addFountain(scene) {
  const config = OVERWORLD.landmarks.fountain;
  const fountain = placeLandmark(scene, 'Shell fountain', config, 0.45);
  const { root } = fountain;
  const stone = new MeshStandardMaterial({ color: 0xc2b4b0, roughness: 0.84 });
  const trim = new MeshStandardMaterial({ color: 0x9195a8, roughness: 0.78 });
  const water = new MeshStandardMaterial({ color: 0x54a9aa, roughness: 0.25, metalness: 0.18 });
  const profile = [
    [0, -0.15], [0.62, -0.15], [0.67, 0.06], [0.73, 0.12], [0.76, 0.24],
    [0.73, 0.32], [0.65, 0.32], [0.58, 0.20], [0.40, 0.13], [0, 0.13],
  ].map(([x, y]) => new Vector2(x, y));
  addPiece(root, new LatheGeometry(profile, 32), stone, 0, 0, 0).castShadow = true;
  addPiece(root, new CylinderGeometry(0.674, 0.614, 0.055, 32), water, 0, 0.217, 0);
  addPiece(root, new CylinderGeometry(0.088, 0.23, 0.45, 12), trim, 0, 0.32, 0);
  const finial = addPiece(root, new SphereGeometry(1, 14, 10), stone, 0, 0.59, 0);
  finial.scale.set(0.17, 0.15, 0.17);

  const rippleGeometry = new TorusGeometry(1, 0.014, 5, 32);
  const ripples = Array.from({ length: 2 }, () => {
    const ring = addPiece(root, rippleGeometry, new MeshBasicMaterial({
      color: 0xcafff5, transparent: true, depthWrite: false,
    }), 0, 0.249, 0);
    ring.rotation.x = -Math.PI / 2;
    return ring;
  });
  const drops = new InstancedMesh(new SphereGeometry(1, 6, 4),
    new MeshBasicMaterial({ color: 0xade9ef }), config.droplets);
  drops.frustumCulled = false;
  root.add(drops);
  const pose = new Object3D();
  const random = createRandom(9401);
  const jets = Array.from({ length: config.droplets }, (_, i) => ({
    direction: (i % 5) * Math.PI * 2 / 5,
    phase: random(),
    reach: random(0.38, 0.57),
  }));

  return {
    ...fountain,
    animate(elapsed) {
      const time = elapsed * config.flowSpeed;
      jets.forEach(({ direction, phase, reach }, i) => {
        const age = (time + phase) % 1;
        const radius = 0.08 + reach * age;
        const height = 0.66 - 0.42 * age + 0.96 * age * (1 - age);
        pose.position.set(Math.cos(direction) * radius, height, Math.sin(direction) * radius);
        pose.scale.set(0.019, 0.029, 0.019);
        pose.updateMatrix();
        drops.setMatrixAt(i, pose.matrix);
      });
      drops.instanceMatrix.needsUpdate = true;
      ripples.forEach((ring, i) => {
        const age = (time + 0.5 * i) % 1;
        ring.scale.setScalar(0.28 + 0.34 * age);
        ring.material.opacity = Math.sin(Math.PI * age) * 0.5;
      });
    },
  };
}

function addChimes(scene) {
  const config = OVERWORLD.landmarks.chimes;
  const chimes = placeLandmark(scene, 'Wind-chime overlook', config, 1.35);
  const { root } = chimes;
  root.rotation.y = -0.38;
  const wood = new MeshStandardMaterial({ color: 0x846667, roughness: 0.85 });
  const brass = new MeshStandardMaterial({ color: 0xe6b47e, roughness: 0.36, metalness: 0.58 });
  const stone = new MeshStandardMaterial({ color: 0x9998ac, roughness: 0.8 });
  addPiece(root, new CylinderGeometry(0.38, 0.46, 0.28, 9), stone, 0, -0.01, 0);
  addPiece(root, new CylinderGeometry(0.063, 0.095, 2.18, 8), wood, 0, 1, 0).castShadow = true;
  addPiece(root, new BoxGeometry(0.82, 0.088, 0.115), wood, 0.28, 2.04, 0);
  addPiece(root, new BoxGeometry(0.44, 0.063, 0.075), wood, 0.16, 1.87, 0).rotation.z = 0.7;

  const mobile = new Group();
  mobile.position.set(0.47, 2.02, 0);
  root.add(mobile);
  addPiece(mobile, new CylinderGeometry(0.012, 0.012, 0.20, 6), brass, 0, -0.09, 0);
  addPiece(mobile, new CylinderGeometry(0.23, 0.23, 0.075, 8), wood, 0, -0.2, 0);
  const tubes = [0.51, 0.43, 0.33, 0.39, 0.28].map((length, i, lengths) => {
    const pivot = new Group();
    const angle = i * Math.PI * 2 / lengths.length;
    pivot.position.set(0.17 * Math.cos(angle), -0.23, 0.17 * Math.sin(angle));
    mobile.add(pivot);
    addPiece(pivot, new CylinderGeometry(0.008, 0.008, 0.13, 5), brass, 0, -0.066, 0);
    addPiece(pivot, new CylinderGeometry(0.029, 0.029, length, 10), brass, 0, -0.13 - length / 2, 0);
    return pivot;
  });
  addPiece(mobile, new CylinderGeometry(0.009, 0.009, 0.84, 6), brass, 0, -0.63, 0);
  addPiece(mobile, new BoxGeometry(0.105, 0.105, 0.028), brass, 0, -1.08, 0).rotation.z = Math.PI / 4;

  return {
    ...chimes,
    animate(elapsed) {
      const time = elapsed * config.swaySpeed;
      mobile.rotation.x = 0.11 * Math.sin(time * 0.78);
      mobile.rotation.z = 0.15 * Math.sin(time);
      tubes.forEach((tube, i) => { tube.rotation.z = 0.13 * Math.sin(time * 1.8 + i * 2.4); });
    },
  };
}

export function addLandmarks(scene) {
  const fountain = addFountain(scene);
  const chimes = addChimes(scene);
  return {
    fountain,
    chimes,
    animateLandmarks(elapsed) {
      fountain.animate(elapsed);
      chimes.animate(elapsed);
    },
  };
}
