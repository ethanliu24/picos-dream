import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRandom } from '../../shared/helpers/random.js';
import { PLACES, heightAt } from './terrain.js';
import { WATER } from './settings.js';

const random = createRandom(WATER.wildlife.seed);

function createJellyfish(scene) {
  const bell = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const strands = [];

  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2;
    const length = random(1.6, 3.2);
    const strand = new THREE.CylinderGeometry(0.035, 0.012, length, 4).translate(
      Math.cos(angle) * 0.55, -length / 2 - 0.1, Math.sin(angle) * 0.55
    );
    strands.push(strand);
  }

  const trail = mergeGeometries(strands);

  const { colors, opacity, bellGlow, trailGlow, size, hollowCount, outerCount, witnessCount } = WATER.wildlife.jellyfish;
  const materials = colors.map((color) => ({
    bell: new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: bellGlow, transparent: true, opacity,
      roughness: 0.3, side: THREE.DoubleSide, depthWrite: false
    }),
    trail: new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: trailGlow })
  }));

  const [hollowX, hollowZ] = PLACES.hollow;
  const [witnessX, witnessZ] = PLACES.jellyfish;
  const witnessBed = heightAt(witnessX, witnessZ);
  const jellies = [];

  const reefCount = hollowCount + outerCount;
  for (let i = 0; i < reefCount + witnessCount; i++) {
    const nearWitness = i >= reefCount;
    const spread = nearWitness ? 14 : i < hollowCount ? 22 : 75;
    const x = (nearWitness ? witnessX : hollowX) + random(-spread, spread);
    const z = (nearWitness ? witnessZ : hollowZ) + random(-spread, spread) - (i >= hollowCount && !nearWitness ? 20 : 0);
    const bed = heightAt(x, z);

    if (bed > -6 || Math.hypot(x - witnessX, z - witnessZ) < 8) continue;

    const material = materials[i % materials.length];
    const jelly = new THREE.Group();
    const dome = new THREE.Mesh(bell, material.bell);

    jelly.add(dome, new THREE.Mesh(trail, material.trail));
    jelly.scale.setScalar(random(...size));
    scene.add(jelly);

    const y = nearWitness ? Math.min(-2.5, Math.max(witnessBed, bed) + random(6, 10)) : random(bed * 0.75, -2.5);
    jellies.push({ jelly, dome, x, z, y, phase: random(0, 6) });
  }

  return (elapsed) => {
    for (const { jelly, dome, x, y, z, phase } of jellies) {
      const beat = Math.sin(elapsed * 1.6 + phase);
      dome.scale.set(1 - beat * 0.12, 0.8 + beat * 0.18, 1 - beat * 0.12);
      jelly.position.set(
        x + Math.sin(elapsed * 0.17 + phase) * 3,
        y + Math.sin(elapsed * 0.4 + phase) * 1.2,
        z + Math.cos(elapsed * 0.13 + phase) * 3
      );
      jelly.rotation.z = Math.sin(elapsed * 0.5 + phase) * 0.15;
    }
  };
}

function createFishGeometry() {
  const body = new THREE.SphereGeometry(1, 10, 8).scale(0.16, 0.26, 0.55);
  const tail = new THREE.ConeGeometry(0.26, 0.42, 4).rotateX(-Math.PI / 2).scale(0.25, 1, 1);
  tail.translate(0, 0, -0.68);

  const fin = new THREE.ConeGeometry(0.12, 0.3, 4).scale(0.3, 1, 1).translate(0, 0.32, 0);

  return mergeGeometries([body, tail, fin]);
}

const SCHOOLS = [
  { center: [-28, -42], radius: 9, color: '#34b750' },
  { center: [26, -38], radius: 11, color: '#6fd3ff' },
  { center: [PLACES.gate[0], PLACES.gate[1]], radius: 10, color: '#aff8fb' },
  { center: [10, -66], radius: 14, color: '#c8ff8f' },
  { center: [52, -84], radius: 12, color: '#ffe36e' },
  { center: [-58, -110], radius: 13, color: '#9fa8ff' },
  { center: [PLACES.pierEnd[0], PLACES.pierEnd[1] - 6], radius: 7, color: '#ff9e7a' }
];

const FISH_PER_SCHOOL = WATER.wildlife.fishPerSchool;

function createFish(scene) {
  const count = SCHOOLS.length * FISH_PER_SCHOOL;
  const material = new THREE.MeshStandardMaterial({
    roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.08
  });

  const mesh = new THREE.InstancedMesh(createFishGeometry(), material, count);
  mesh.frustumCulled = false;

  const fish = [];
  const color = new THREE.Color();

  SCHOOLS.forEach(({ center: [x, z], radius, color: schoolColor }) => {
    const bed = heightAt(x, z);

    for (let i = 0; i < FISH_PER_SCHOOL; i++) {
      fish.push({
        x, z,
        y: random(bed + 1.5, Math.min(bed * 0.35, -1.5)),
        orbit: radius * random(0.45, 1.15),
        speed: random(0.25, 0.45) * (i % 2 === 0 ? -1 : 1),
        phase: random(0, Math.PI * 2),
        size: random(0.45, 1)
      });

      color.set(schoolColor).offsetHSL(random(-0.04, 0.04), 0, random(-0.08, 0.08));
      mesh.setColorAt(fish.length - 1, color);
    }
  });

  scene.add(mesh);

  const scratch = new THREE.Object3D();

  return (elapsed) => {
    fish.forEach(({ x, y, z, orbit, speed, phase, size }, i) => {
      const angle = elapsed * speed + phase;
      const wobble = Math.sin(elapsed * 0.7 + phase * 3);

      scratch.position.set(
        x + Math.cos(angle) * (orbit + wobble),
        y + Math.sin(elapsed * 0.9 + phase) * 0.6,
        z + Math.sin(angle) * (orbit + wobble)
      );

      const heading = -angle + (speed > 0 ? 0 : Math.PI);
      scratch.rotation.set(0, heading + Math.sin(elapsed * 9 + phase) * 0.18, 0);
      scratch.scale.setScalar(size);
      scratch.updateMatrix();

      mesh.setMatrixAt(i, scratch.matrix);
    });

    mesh.instanceMatrix.needsUpdate = true;
  };
}

function createGulls(scene) {
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide });
  const wing = new THREE.BufferGeometry();

  wing.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, -0.35,
    0, 0, 0.35,
    1.9, 0, 0.1
  ], 3));

  wing.computeVertexNormals();

  const gulls = [];

  for (let i = 0; i < WATER.wildlife.gulls; i++) {
    const gull = new THREE.Group();

    const wings = [1, -1].map((side) => {
      const mesh = new THREE.Mesh(wing, material);
      mesh.scale.x = side;
      gull.add(mesh);
      return mesh;
    });

    scene.add(gull);

    const overLighthouse = i > 5;
    const [centerX, centerZ] = overLighthouse
      ? PLACES.lighthouse
      : [random(-30, 30), random(-20, 30)];

    gulls.push({
      gull, wings, centerX, centerZ,
      height: overLighthouse ? random(50, 62) : random(26, 44),
      orbit: random(14, 34),
      speed: random(0.16, 0.3),
      phase: random(0, 6)
    });
  }

  return (elapsed) => {
    for (const { gull, wings, centerX, centerZ, height, orbit, speed, phase } of gulls) {
      const angle = elapsed * speed + phase;

      gull.position.set(
        centerX + Math.cos(angle) * orbit,
        height + Math.sin(elapsed * 0.5 + phase) * 2,
        centerZ + Math.sin(angle) * orbit
      );

      gull.rotation.y = -angle;

      const flap = Math.sin(elapsed * 5 + phase) * 0.5;
      wings[0].rotation.z = flap;
      wings[1].rotation.z = -flap;
    }
  };
}

export function createCreatures(scene) {
  const animations = [createJellyfish(scene), createFish(scene), createGulls(scene)];

  return {
    animate(elapsed) {
      for (const animate of animations) animate(elapsed);
    }
  };
}
