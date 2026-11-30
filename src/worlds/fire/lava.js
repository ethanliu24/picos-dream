import * as THREE from 'three';
import { FIRE } from './settings.js';
import { LAVA_GLSL } from './shaders.js';

const { caldera: CALDERA, map: MAP, segments } = FIRE.terrain;
const { level: LAVA_LEVEL, radius: SEA_RADIUS, brightness } = FIRE.lava;

const seaVertexShader = /* glsl */ `
    #include <fog_pars_vertex>

    varying vec3 vWorld;

    void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;

        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;

        #include <fog_vertex>
    }
`;

const seaFragmentShader = /* glsl */ `
    #include <fog_pars_fragment>

    ${LAVA_GLSL}

    uniform float uTime;
    uniform float uBrightness;
    uniform sampler2D uHeightMap;
    uniform int uTerrainSegments;
    uniform vec3 uMapRect; // minX, minZ, size
    uniform vec4 uCaldera; // x, z, radius, north inset

    varying vec3 vWorld;

    float bedAt(vec2 point) {
        vec2 uv = (point - uMapRect.xy) / uMapRect.z;

        if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) {
            return -9.0;
        }

        // The terrain splits each grid cell along the same diagonal.
        vec2 grid = uv * float(uTerrainSegments);
        ivec2 cell = min(ivec2(grid), ivec2(uTerrainSegments - 1));
        vec2 offset = grid - vec2(cell);
        float a = texelFetch(uHeightMap, cell, 0).r;
        float b = texelFetch(uHeightMap, cell + ivec2(0, 1), 0).r;
        float c = texelFetch(uHeightMap, cell + ivec2(1, 1), 0).r;
        float d = texelFetch(uHeightMap, cell + ivec2(1, 0), 0).r;
        if (offset.x + offset.y <= 1.0) {
            return a + (d - a) * offset.x + (b - a) * offset.y;
        }
        return c + (b - c) * (1.0 - offset.x) + (d - c) * (1.0 - offset.y);
    }

    // Gas bubbles that swell, burst, and leave a spreading ring.
    float bubbles(vec2 p, float time) {
        vec2 grid = p / 7.0;
        vec2 cell = floor(grid);
        vec2 seed = hash22(cell);

        float clock = time * (0.12 + seed.x * 0.2) + seed.y * 10.0;
        float age = fract(clock);

        vec2 center = 0.25 + 0.5 * hash22(cell + floor(clock));
        float reach = length(fract(grid) - center) * 7.0;
        float radius = age * 2.4;

        float ring = 1.0 - smoothstep(0.0, 0.4, abs(reach - radius));
        float dome = 1.0 - smoothstep(0.0, radius * 0.7 + 0.01, reach);

        return (ring * 0.55 + dome * 0.6) * (1.0 - age);
    }

    void main() {
        vec2 p = vWorld.xz;
        float depth = vWorld.y - bedAt(p);
        if (depth < 0.0) discard;
        float range = length(cameraPosition - vWorld);

        // The lake turns slowly around the temple; the open sea drifts past.
        vec2 fromCenter = p - uCaldera.xy;
        float centerDistance = length(fromCenter);
        float northness = fromCenter.y / max(centerDistance, 0.000001);
        float shoreRadius = uCaldera.z - uCaldera.w * smoothstep(0.3, 1.0, northness);
        float lake = 1.0 - smoothstep(
            shoreRadius,
            shoreRadius + 25.0,
            centerDistance
        );

        vec2 swirl = vec2(-fromCenter.y, fromCenter.x) / uCaldera.z;
        vec2 flow = mix(vec2(0.4, 0.14), swirl * 1.2, lake);

        float melt = mix(-0.2, 0.08, lake)
            + 0.3 * (fbm(p * 0.012 + uTime * 0.01) - 0.5);

        // Two copies of the pattern slide along the flow and cross-fade, so it never smears.
        vec2 uv = p * 0.085;
        float phase = fract(uTime * 0.045);

        float heat = mix(
            lavaHeat(uv - flow * phase * 5.0, uTime, melt),
            lavaHeat(uv - flow * fract(phase + 0.5) * 5.0 + 11.7, uTime, melt),
            abs(1.0 - 2.0 * phase)
        );

        heat += bubbles(p, uTime) * lake * 0.5;

        // Far away the pattern would shimmer, so it settles into an even glow.
        float detail = 1.0 / (1.0 + range * 0.0022);
        heat = mix(0.3 + melt * 0.25, heat, detail);

        // Where lava touches rock it stays bright.
        heat = max(heat, 1.0 - smoothstep(0.0, 1.1, depth)) * 0.95;

        vec3 crust = vec3(0.03, 0.015, 0.02) * (0.5 + fbm(p * 0.7));

        gl_FragColor = vec4(crust + blackbody(heat) * uBrightness, 1.0);

        #include <fog_fragment>
    }
`;

const flowVertexShader = /* glsl */ `
    #include <fog_pars_vertex>

    attribute vec3 aFlow; // across 0..1, steepness 0..1, speed

    varying vec2 vUv;
    varying vec3 vFlow;

    void main() {
        vUv = uv;
        vFlow = aFlow;

        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        #include <fog_vertex>
    }
`;

const flowFragmentShader = /* glsl */ `
    #include <fog_pars_fragment>

    ${LAVA_GLSL}

    uniform float uTime;
    uniform float uBrightness;

    varying vec2 vUv; // metres across, metres along
    varying vec3 vFlow;

    void main() {
        float fromEdge = 1.0 - abs(vFlow.x * 2.0 - 1.0);
        float falling = vFlow.y;

        // Level stretches carry crust plates along; falling lava tears into bright streaks.
        vec2 level = vec2(vUv.x, vUv.y - uTime * vFlow.z) * 0.3;
        float levelHeat = lavaHeat(level, uTime, 0.2);

        float drop = vUv.y - uTime * vFlow.z * 4.0;
        float streak = fbm(vec2(vUv.x * 1.3, drop * 0.11));
        float spray = fbm(vec2(vUv.x * 4.0 + 3.0, drop * 0.32));

        float fallHeat = 0.42 + 0.55 * streak + 0.4 * spray;
        float heat = mix(levelHeat, fallHeat, falling);

        heat *= 0.6 + 0.4 * smoothstep(0.0, 0.4, fromEdge);

        // Falls have ragged edges.
        if (fromEdge + (spray - 0.5) * 0.55 * falling < 0.03) discard;

        vec3 crust = vec3(0.03, 0.018, 0.02) * (1.0 - falling);

        gl_FragColor = vec4(crust + blackbody(heat) * uBrightness, 1.0);

        #include <fog_fragment>
    }
`;

/** A strip through 'points', 'width' wide along the fixed horizontal direction 'right'. */
function createRibbonGeometry(points, right, width, speed) {
  const positions = [];
  const uvs = [];
  const flows = [];
  const indices = [];

  let along = 0;

  points.forEach((point, i) => {
    if (i > 0) along += point.distanceTo(points[i - 1]);

    const before = points[Math.max(i - 1, 0)];
    const after = points[Math.min(i + 1, points.length - 1)];

    const steepness = Math.abs(after.y - before.y) / (after.distanceTo(before) || 1);

    for (const side of [-1, 1]) {
      positions.push(
        point.x + (right.x * side * width) / 2,
        point.y + (right.y * side * width) / 2,
        point.z + (right.z * side * width) / 2
      );

      uvs.push((side * width) / 2, along);
      flows.push(side * 0.5 + 0.5, steepness, speed);
    }

    if (i > 0) {
      const a = (i - 1) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });

  const geometry = new THREE.BufferGeometry();

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('aFlow', new THREE.Float32BufferAttribute(flows, 3));

  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  return geometry;
}

/** Fills in the per-vertex flow data for a geometry that already has 0..1 UVs. */
function setFlow(geometry, scaleU, scaleV, steepness, speed) {
  const uv = geometry.attributes.uv;
  const flows = new Float32Array(uv.count * 3);

  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * scaleU, uv.getY(i) * scaleV);
    flows.set([0.5, steepness, speed], i * 3);
  }

  uv.needsUpdate = true;
  geometry.setAttribute('aFlow', new THREE.BufferAttribute(flows, 3));

  return geometry;
}

export function createLava(scene, { time, heightMap }) {
  const fog = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog);

  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(SEA_RADIUS, 64).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: {
        ...fog(),
        uTime: time,
        uBrightness: { value: brightness },
        uTerrainSegments: { value: segments },
        uHeightMap: { value: heightMap },
        uMapRect: {
          value: new THREE.Vector3(MAP.minX, MAP.minZ, MAP.size),
        },
        uCaldera: {
          value: new THREE.Vector4(CALDERA.x, CALDERA.z, CALDERA.radius, CALDERA.northInset),
        },
      },
      vertexShader: seaVertexShader,
      fragmentShader: seaFragmentShader,
      fog: true,
    })
  );

  sea.position.y = LAVA_LEVEL;
  sea.frustumCulled = false;
  scene.add(sea);

  const flowMaterial = new THREE.ShaderMaterial({
    uniforms: {
      ...fog(),
      uTime: time,
      uBrightness: { value: brightness },
    },
    vertexShader: flowVertexShader,
    fragmentShader: flowFragmentShader,
    fog: true,
    side: THREE.DoubleSide,
  });

  const add = (parent, geometry) => {
    const mesh = new THREE.Mesh(geometry, flowMaterial);
    parent.add(mesh);
    return mesh;
  };

  return {
    /** Lava running along a path of points, in 'parent's space. */
    ribbon(points, { width, right, speed = 2, parent = scene }) {
      return add(parent, createRibbonGeometry(points, right, width, speed));
    },

    /** A round stream of lava along a curve, flowing from its start to its end. */
    stream(curve, radius, { speed = 1.5, parent = scene } = {}) {
      const geometry = new THREE.TubeGeometry(curve, 48, radius, 8);

      // Tube UVs run along the curve in U; the shader wants the flow in V.
      const uv = geometry.attributes.uv;

      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getY(i), uv.getX(i));
      }

      uv.needsUpdate = true;

      return add(
        parent,
        setFlow(geometry, radius * 6.3, curve.getLength(), 1, speed)
      );
    },

    /** A still, level pool. */
    pool(position, radius, { parent = scene } = {}) {
      const geometry = new THREE.CircleGeometry(radius, 28).rotateX(-Math.PI / 2);

      const mesh = add(
        parent,
        setFlow(geometry, radius * 2, radius * 2, 0, 0.12)
      );

      mesh.position.copy(position);
      return mesh;
    },

    update(cameraPosition) {
      sea.position.x = cameraPosition.x;
      sea.position.z = cameraPosition.z;
    },
  };
}
