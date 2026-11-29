import {
  AdditiveBlending, BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute,
  Mesh, MeshBasicMaterial, PlaneGeometry, Points, PointsMaterial,
  RingGeometry, ShaderMaterial, SphereGeometry, Vector3,
} from 'three';
import { createFinisherBurst } from './finisher-burst.js';
import { createShockRing } from './shock-ring.js';
import { createSolarBeam, createSolarShell, createSolarSurface } from './solar-materials.js';

const SWEEP_SEGMENTS = 48;
const SPARK_COUNT = 64;
const TAU = Math.PI * 2;
const UP = new Vector3(0, 1, 0);

function swordRibbon() {
  const positions = [], colors = [], indices = [];
  for (let i = 0; i <= SWEEP_SEGMENTS; i++) {
    const t = i / SWEEP_SEGMENTS;
    const angle = -2.4 + 4.05 * t;
    const width = 0.16 * Math.sin(t * Math.PI) ** 0.8;
    for (const radius of [1 - width, 1]) {
      positions.push(1.54 * radius * Math.cos(angle), 0.63 * radius * Math.sin(angle), 0);
    }
    colors.push(1.6, 0.42, 0.1, 2.1, 1.55, 0.75);
    if (i === SWEEP_SEGMENTS) continue;
    const start = i * 2;
    indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return new Mesh(geometry, new MeshBasicMaterial({
    vertexColors: true, transparent: true, side: DoubleSide, depthWrite: false, toneMapped: false,
    blending: AdditiveBlending,
  }));
}

export function createFinisherEffects(scene, viewCamera, tuning) {
  const ribbon = swordRibbon();
  const glow = new Mesh(new CylinderGeometry(0.015, 0.044, 0.85, 8),
    new MeshBasicMaterial({ color: 0xffd77e, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false }));
  glow.material.color.multiplyScalar(2.5);
  const sigil = new Mesh(new RingGeometry(0.86, 1, 12), glow.material.clone());
  const floorSigil = createShockRing(scene, 0xd69a48);
  const goldWave = createShockRing(scene, 0xffcc79, 2.25);
  const whiteWave = createShockRing(scene, 0xffedc8, 2.9);
  const moonWave = createShockRing(scene, 0xb893ff, 1.85);
  const roarRings = Array.from({ length: 4 }, () => createShockRing(scene, 0xffae4d, 1.9));
  const sunGeometry = new SphereGeometry(1, 48, 28);
  const solarTime = { value: 0 };
  const burst = createFinisherBurst(scene, solarTime, tuning);
  const sun = new Mesh(sunGeometry, createSolarSurface(solarTime));
  const halo = new Mesh(sunGeometry, createSolarShell(solarTime, 0xff8b24, 0xffefc3));
  const corona = new Mesh(sunGeometry, createSolarShell(solarTime, 0xff4d0b, 0xffcc68));
  const roarShells = Array.from({ length: 4 }, () =>
    new Mesh(sunGeometry, createSolarShell(solarTime, 0xff862e, 0xffedbb)));
  const trail = new Mesh(new CylinderGeometry(1, 0.02, 1, 24, 1, true), createSolarBeam(solarTime, 0xff6b14, 0xffe7ad));
  const contactLight = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
    uniforms: { strength: { value: 0 } },
    vertexShader: `
      varying vec2 vGlow;
      void main() {
        vGlow = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vGlow;
      uniform float strength;
      void main() {
        vec2 p = abs(vGlow);
        float core = exp(-28.0 * dot(p, p));
        float horizontal = exp(-44.0 * p.y - 5.2 * p.x);
        float vertical = exp(-44.0 * p.x - 5.2 * p.y);
        float fade = 1.0 - smoothstep(0.48, 0.95, length(p));
        float alpha = min(1.0, core + 0.63 * (horizontal + vertical)) * strength * fade;
        gl_FragColor = vec4(2.5, 1.46, 0.64, alpha);
      }
    `,
  }));
  scene.add(sun, halo, corona, ...roarShells, trail, contactLight);
  const sparkPositions = new Float32BufferAttribute(new Float32Array(SPARK_COUNT * 3), 3);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', sparkPositions);
  const material = new PointsMaterial({
    color: 0xffcb78, size: 0.085, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
  });
  material.color.multiplyScalar(2.2);
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `
      float sparkRadius = length(gl_PointCoord - 0.5);
      diffuseColor.a *= 1.0 - smoothstep(0.13, 0.5, sparkRadius);
      #include <alphatest_fragment>
    `);
  };
  const sparks = new Points(geometry, material);
  sparks.frustumCulled = false;
  scene.add(ribbon, glow, sigil, sparks);
  const tip = new Vector3();
  const bladeCenter = new Vector3();
  const direction = new Vector3();

  function drawSparks(center, progress, burst) {
    sparks.visible = true;
    sparks.position.copy(center);
    material.opacity = burst ? (1 - progress) ** 2 : Math.sin(progress * Math.PI) * 0.88;
    for (let i = 0; i < SPARK_COUNT; i++) {
      const fraction = (i * 0.61803398875) % 1;
      const angle = i * 2.39996 + (burst ? 0 : progress * 5);
      const radius = burst ? (1.5 + fraction * 5.8) * progress ** 0.66 :
        (0.65 + fraction * 1.8) * (1 - progress) ** 1.4;
      const height = burst ? Math.sin(i * 4.4) * radius * 0.68 :
        Math.sin(i * 1.9 + progress * TAU) * radius * 0.62;
      sparkPositions.setXYZ(i, Math.cos(angle) * radius, height, Math.sin(angle) * radius);
    }
    sparkPositions.needsUpdate = true;
  }

  function charge(playerPosition, blade, progress, reducedMotion) {
    if (!blade) return;
    blade.localToWorld(tip.set(0, 0.95, 0));
    blade.localToWorld(bladeCenter.set(0, 0.52, 0));
    glow.visible = true;
    glow.position.copy(bladeCenter);
    blade.getWorldQuaternion(glow.quaternion);
    blade.getWorldScale(glow.scale);
    glow.material.opacity = 0.22 + progress * 0.75;
    if (reducedMotion) return;
    sigil.visible = true;
    sigil.position.copy(tip);
    sigil.quaternion.copy(viewCamera.quaternion);
    sigil.rotateZ(progress * 2.8);
    sigil.scale.setScalar(0.19 + Math.sin(progress * Math.PI) * 0.37);
    sigil.material.opacity = Math.sin(progress * Math.PI) * 0.85;
    floorSigil.show(playerPosition, 0.7 + progress * 0.65, 0.06, Math.sin(progress * Math.PI) * 0.62);
    drawSparks(tip, progress, false);
  }

  function sweep(center, progress, scale, opacity) {
    ribbon.position.copy(center);
    ribbon.quaternion.copy(viewCamera.quaternion);
    ribbon.rotateZ(0.56);
    ribbon.scale.setScalar(scale);
    const head = Math.ceil(SWEEP_SEGMENTS * progress);
    const tail = Math.floor(SWEEP_SEGMENTS * Math.max(0, progress - 0.62));
    ribbon.geometry.setDrawRange(tail * 6, (head - tail) * 6);
    ribbon.material.opacity = opacity;
    ribbon.visible = progress > 0 && opacity > 0;
  }

  function clearCharge() {
    floorSigil.hide();
    glow.visible = sigil.visible = sparks.visible = false;
  }

  function roar(center, time) {
    solarTime.value = time;
    for (const [index, ring] of roarRings.entries()) {
      const age = time - index * 0.13;
      const shell = roarShells[index];
      shell.visible = age >= 0 && age < 0.42;
      if (shell.visible) {
        shell.position.copy(center).y += 0.48;
        shell.scale.setScalar(0.46 + age * 7.4);
        shell.material.uniforms.uOpacity.value = 0.82 * (1 - age / 0.42) ** 2;
      }
      if (age < 0 || age > 0.55) ring.hide();
      else ring.show(center, 0.6 + age * 9, 0.12, 0.85 * (1 - age / 0.55));
    }
  }

  function solar(center, radius, time, gather) {
    solarTime.value = time;
    sun.visible = halo.visible = corona.visible = true;
    sun.position.copy(center);
    halo.position.copy(center);
    corona.position.copy(center);
    sun.scale.setScalar(radius);
    halo.scale.setScalar(radius * 1.12);
    corona.scale.setScalar(radius * (1.34 + Math.sin(time * 9) * 0.025));
    corona.material.uniforms.uOpacity.value = 0.53;
    if (gather) drawSparks(center, 0.2 + (time * 1.9) % 0.64, false);
  }

  function solarTrail(from, to, speed) {
    const distance = direction.subVectors(to, from).length();
    trail.visible = distance > 0.001 && speed > 0;
    if (!trail.visible) return;
    direction.multiplyScalar(1 / distance);
    const length = Math.min(distance, 1.1 + speed * 3.5);
    trail.position.copy(to).addScaledVector(direction, -length * 0.72);
    trail.quaternion.setFromUnitVectors(UP, direction);
    trail.scale.set(0.85 + speed * 0.58, length, 0.85 + speed * 0.58);
    trail.material.uniforms.uOpacity.value = 0.28 + speed * 0.68;
  }

  function contact(center, size, strength) {
    contactLight.visible = strength > 0;
    contactLight.position.copy(center);
    contactLight.quaternion.copy(viewCamera.quaternion);
    contactLight.rotateZ(0.42);
    contactLight.scale.setScalar(size);
    contactLight.material.uniforms.strength.value = strength;
  }

  function solarBurst(center, floor, age) {
    solarTime.value = 4 + age;
    burst.show(center, floor, age);
  }

  function embers(center, time, opacity) {
    sparks.visible = true;
    sparks.position.copy(center);
    material.opacity = opacity;
    for (let i = 0; i < SPARK_COUNT; i++) {
      const angle = i * 2.39996;
      const radius = 1 + (i * 0.618 % 1) * 6;
      const height = Math.max(0.06, 2.8 + (i * 0.382 % 1) * 5.2 - time ** 2 * (0.8 + i % 5 * 0.45));
      sparkPositions.setXYZ(i, Math.cos(angle) * radius, height, Math.sin(angle) * radius);
    }
    sparkPositions.needsUpdate = true;
  }

  function impact(center, impactPoint, progress, reducedMotion, radius) {
    const spread = 1 - (1 - progress) ** 3;
    goldWave.show(center, 1.05 + spread * (reducedMotion ? 2.1 : radius * 0.91), 0.11 + (1 - progress) * 0.19,
      0.9 * (1 - progress) ** 2);
    if (!reducedMotion) {
      whiteWave.show(center, 1.13 + spread * radius, 0.08, 0.83 * (1 - progress) ** 3);
      if (progress > 0.13) {
        const echo = (progress - 0.13) / 0.87;
        moonWave.show(center, 0.82 + radius * 0.8 * echo ** 0.66, 0.32, 0.8 * (1 - echo) ** 2);
      }
      drawSparks(impactPoint, progress, true);
    }
  }

  function hide() {
    clearCharge();
    for (const ring of roarRings) ring.hide();
    goldWave.hide();
    whiteWave.hide();
    moonWave.hide();
    for (const shell of roarShells) shell.visible = false;
    burst.hide();
    ribbon.visible = sun.visible = halo.visible = corona.visible = false;
    trail.visible = contactLight.visible = false;
  }
  hide();
  return { charge, sweep, clearCharge, impact, roar, solar, solarTrail, contact, solarBurst, embers, hide };
}
