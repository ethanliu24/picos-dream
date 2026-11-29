import {
  AdditiveBlending, BufferGeometry, CylinderGeometry, Float32BufferAttribute, LineSegments,
  Mesh, MeshBasicMaterial, Points, ShaderMaterial, SphereGeometry,
} from 'three';
import { createSolarBeam, createSolarShell } from './solar-materials.js';

function buildEjecta(count, streaks) {
  const position = [];
  const timing = [];
  for (let i = 0; i < count; i++) {
    const spread = (i * 0.61803398875) % 1;
    const angle = i * 2.39996323;
    const groundBurst = !streaks && i % 3 === 0;
    const speed = streaks ? 19 + spread * 26 : groundBurst ? 3 + spread * 11 : 4 + spread * 19;
    const lift = (i * 0.754877666) % 1;
    const life = streaks ? 0.24 + lift * 0.49 : 0.48 + lift * 0.9;
    const color = i % 9 === 0 ? 1 : (i * 0.41421356) % 1 * 0.7;
    for (let end = 0; end < (streaks ? 2 : 1); end++) {
      position.push(Math.cos(angle) * speed, groundBurst ? 0.4 + lift * 0.8 : 1 + lift * speed * 0.64,
        Math.sin(angle) * speed);
      timing.push(life, spread, color, end);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('aTiming', new Float32BufferAttribute(timing, 4));
  const material = new ShaderMaterial({
    defines: streaks ? { STREAKS: 1 } : {},
    uniforms: { uAge: { value: 0 } },
    transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
    vertexShader: `
      attribute vec4 aTiming;
      uniform float uAge;
      varying float vFade, vColor;
      void main() {
        float life = aTiming.x;
        float t = clamp(uAge / life, 0.0, 1.0);
        float lag = (0.018 + aTiming.y * 0.062) * aTiming.w;
        float age = max(0.0, min(uAge, life) - lag);
        float distance = (1.0 - exp(-2.2 * age)) / 2.2;
        vec3 local = position * distance;
        local.y -= age * age * (3.0 + aTiming.y * 4.0);
        vec4 mv = modelViewMatrix * vec4(local, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((42.0 + aTiming.y * 128.0) / max(3.5, -mv.z), 1.0, 22.0);
        vFade = (1.0 - t) * smoothstep(0.0, 0.05, uAge) * (1.0 - aTiming.w * 0.84);
        vColor = aTiming.z;
      }
    `,
    fragmentShader: `
      varying float vFade, vColor;
      void main() {
        if (vFade <= 0.002) discard;
        float fade = vFade;
        #ifndef STREAKS
          float radius = length(gl_PointCoord - 0.5);
          fade *= exp(-20.0 * radius * radius) * (1.0 - smoothstep(0.24, 0.5, radius));
        #endif
        vec3 light = mix(vec3(2.7, 0.34, 0.036), vec3(4.5, 2.65, 0.91), vColor);
        light = mix(light, vec3(1.65, 0.65, 3.3), smoothstep(0.86, 1.0, vColor));
        #ifdef STREAKS
          light *= 1.7;
        #endif
        gl_FragColor = vec4(light, fade);
      }
    `,
  });
  const object = streaks ? new LineSegments(geometry, material) : new Points(geometry, material);
  object.frustumCulled = false;
  return object;
}

export function createFinisherBurst(scene, clock, { particles, streaks, pillarHeight }) {
  const sphere = new SphereGeometry(1, 36, 20);
  const shockShell = new Mesh(sphere, createSolarShell(clock, 0xff841f, 0xfff1ce));
  const afterShell = new Mesh(sphere, createSolarShell(clock, 0xb98fff, 0xffe8c2));
  const core = new Mesh(sphere, new MeshBasicMaterial({
    color: 0xffdfa5, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
  }));
  core.material.color.multiplyScalar(3.8);
  const pillar = new Mesh(new CylinderGeometry(0.76, 1, 1, 32, 1, true), createSolarBeam(clock, 0xff991f, 0xffedba));
  const sparks = buildEjecta(particles, false);
  const trails = buildEjecta(streaks, true);
  const elements = [shockShell, afterShell, core, pillar, sparks, trails];
  scene.add(...elements);

  function shell(mesh, center, age, lifetime, extent) {
    const t = Math.min(1, age / lifetime);
    mesh.visible = t < 1;
    mesh.position.copy(center);
    mesh.scale.setScalar(0.65 + extent * (1 - (1 - t) ** 3));
    mesh.material.uniforms.uOpacity.value = 0.9 * (1 - t) ** 2;
  }

  function show(center, floor, age) {
    shell(shockShell, center, age, 0.58, 10.3);
    shell(afterShell, center, age, 1.10, 14.5);
    const flare = Math.min(1, age / 0.23);
    core.visible = flare < 1;
    core.position.copy(center);
    core.scale.setScalar(0.42 + flare * 3.9);
    core.material.opacity = 0.82 * (1 - flare) ** 2;

    const rise = Math.min(1, age / 0.76);
    const width = 1.8 * (1 - rise ** 0.66) * Math.min(1, 0.35 + age * 22);
    const height = pillarHeight * Math.min(1, 0.4 + age * 8);
    pillar.visible = rise < 1;
    pillar.position.copy(floor).y += height * 0.5;
    pillar.scale.set(width, height, width);
    pillar.material.uniforms.uOpacity.value = 0.94 * (1 - rise) ** 1.4;

    for (const object of [sparks, trails]) {
      object.visible = age < 1.4;
      object.position.copy(center);
      object.material.uniforms.uAge.value = age;
    }
  }

  function hide() {
    for (const element of elements) element.visible = false;
  }

  hide();
  return { show, hide };
}
