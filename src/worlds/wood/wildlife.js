import { createRoamer } from './roaming.js';
import { Color, Float32BufferAttribute, InstancedMesh, MeshStandardMaterial, Object3D, SphereGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRandom } from '../../shared/helpers/random.js';
import { TAU } from './forms.js';
import { WOOD, groveCentres } from './settings.js';

import { addMammals } from './mammals.js';

// Bake the markings and wing hinges into one reusable mesh per species.
function animalGeometry(kind, cfg) {
  const parts = [];
  function oval(x, y, z, width, height, depth, color, tilt = 0, glow = 0, wing = 0) {
    const part = new SphereGeometry(1, 10, 7);
    part.scale(width, height, depth).rotateX(tilt).translate(x, y, z);
    const tint = new Color(color), colors = [], markings = [], wings = [];
    for (let i = 0; i < part.attributes.position.count; i++) {
      colors.push(tint.r, tint.g, tint.b);
      markings.push(glow);
      wings.push(wing);
    }
    part.setAttribute('color', new Float32BufferAttribute(colors, 3));
    part.setAttribute('marking', new Float32BufferAttribute(markings, 1));
    part.setAttribute('wingSide', new Float32BufferAttribute(wings, 1));
    parts.push(part);
  }
  if (kind === 'songbirds') {
    oval(0,0,0,.16,.17,.29,cfg.feather);
    oval(0,.065,.22,.12,.13,.14,cfg.marking);
    oval(0,.052,.36,.052,.047,.10,0x725443);
    for (const side of [-1,1]) {
      oval(side*.105,.10,.26,.024,.025,.022,0x232c30);
      oval(side*.36,0,-.015,.28,.036,.14,cfg.feather,0,0,side);
      oval(side*.57,0,-.075,.16,.028,.085,cfg.marking,0,.55,side);
      oval(side*.065,.014,-.30,.044,.03,.22,cfg.feather);
    }
  } else if (kind === 'owls') {
    oval(0, 0, 0, .18, .18, .36, cfg.feather);
    oval(0, .09, .24, .21, .18, .16, cfg.feather);
    oval(0, -.015, -.32, .17, .045, .21, cfg.feather);
    for (const side of [-1, 1]) {
      oval(side*.44, 0, 0, .34, .046, .22, cfg.feather, 0, 0, side);
      oval(side*.79, 0, -.09, .23, .033, .13, cfg.marking, 0, .25, side);
      oval(side*.082, .12, .37, .078, .085, .025, 0xe7dbbc);
      oval(side*.082, .13, .396, .032, .038, .014, cfg.marking, 0, 1);
    }
  } else {
    oval(0, .23, -.05, .20, .23, .33, cfg.fur);
    oval(0, .43, .20, .15, .16, .17, cfg.fur);
    oval(0, .26, -.36, .093, .10, .095, cfg.marking);
    for (const side of [-1, 1]) {
      oval(side*.076, .68, .16, .047, .195, .055, cfg.fur, -.23);
      oval(side*.076, .70, .20, .028, .14, .022, cfg.marking, -.23, .65);
      oval(side*.12, .45, .293, .026, .031, .025, 0x362d39);
      oval(side*.15, .14, -.15, .11, .14, .18, cfg.fur);
      oval(side*.12, .053, .13, .062, .05, .15, cfg.fur);
    }
  }
  const geometry = mergeGeometries(parts);
  parts.forEach(part => part.dispose());
  return geometry;
}

function addSpecies(scene, kind, seedOffset) {
  const cfg = WOOD[kind];
  const flying = Boolean(cfg.altitude);
  const centres = groveCentres();
  if (!cfg.perGrove || !centres.length) return () => {};
  const random = createRandom(WOOD.seed + seedOffset);
  const material = new MeshStandardMaterial({ roughness: .86, vertexColors: true });
  const time = { value: 0 };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      time, glow: { value: cfg.glow }, flapSpeed: { value: cfg.flapSpeed ?? 0 },
      flapAngle: { value: cfg.flapAngle ?? 0 },
    });
    shader.vertexShader = 'attribute float marking, wingSide; varying float lightMark; uniform float time, flapSpeed, flapAngle;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        lightMark = marking;
        float phase = time * flapSpeed + float(gl_InstanceID) * 2.4;
        float angle = wingSide * flapAngle * sin(phase) * smoothstep(-.8,.45,sin(phase*.19));
        vec2 joint = vec2(.14 * wingSide, 0.);
        vec2 arm = transformed.xy - joint;
        transformed.xy = joint + mat2(cos(angle),sin(angle),-sin(angle),cos(angle)) * arm;`);
    shader.fragmentShader = 'varying float lightMark; uniform float glow;\n' +
      shader.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * lightMark * glow;');
  };
  const actors = [];
  const habitats = [...cfg.groves];
  for (let i = WOOD.groves.length; i < centres.length; i++) {
    if (i % 3 === seedOffset % 3) habitats.push(i);
  }
  for (const index of habitats) {
    if (!centres[index]) continue;
    const [x, z] = centres[index];
    for (let i = 0; i < cfg.perGrove; i++) {
      actors.push({ roam: createRoamer(random,x+random(-1,1),z+random(-1,1), !flying), phase: random(), pace: random(.82, 1.15),
        height: flying ? random(...cfg.altitude) : 0, scale: random(...cfg.scale), start: random(0, TAU) });
    }
  }
  const mesh = new InstancedMesh(animalGeometry(kind, cfg), material, actors.length);
  mesh.name = kind;
  mesh.frustumCulled = false;
  scene.add(mesh);
  const pose = new Object3D();
  function animate(elapsed, player) {
    time.value = elapsed;
    mesh.count = 0;
    actors.forEach(a => {
      let distance, height, pitch;
      if (flying) {
        distance = elapsed * cfg.pace * a.pace;
        const angle = a.start + elapsed*a.pace;
        height = a.height + .24 * Math.sin(angle * 2);
        pitch = .08 * Math.cos(angle * 2);
      } else {
        // Advance only during the hop, then pause with paws on the ground.
        const cycle = a.phase + elapsed * a.pace / cfg.cycleSeconds;
        const leap = Math.min(1, (cycle % 1) * 2.8);
        distance = (Math.floor(cycle) + leap) * cfg.hopDistance;
        height = cfg.hopHeight * Math.sin(Math.PI * leap);
        pitch = -.20 * Math.sin(TAU * leap);
      }
      const route = a.roam(distance);
      if (Math.hypot(route.x-player.x,route.z-player.z) > WOOD.wildlifeViewDistance) return;
      pose.position.set(route.x,height,route.z);
      pose.rotation.set(pitch, route.yaw, 0, 'YXZ');
      pose.scale.setScalar(a.scale);
      pose.updateMatrix();
      mesh.setMatrixAt(mesh.count++, pose.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
  mesh.count = 0;
  return animate;
}

export function addWildlife(scene) {
  const populations = [
    addSpecies(scene, 'hares', 29), addSpecies(scene, 'owls', 61),
    addSpecies(scene, 'songbirds', 93), addMammals(scene),
  ];
  return (elapsed, player) => {
    for (const animate of populations) animate(elapsed, player);
  };
}
