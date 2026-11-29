import {
  Color, ConeGeometry, DynamicDrawUsage, InstancedMesh, MeshStandardMaterial, Object3D, SphereGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRandom } from '../../shared/helpers/random.js';
import { TAU } from './forms.js';
import { WOOD } from './settings.js';

function fishGeometry() {
  const pieces = [
    new SphereGeometry(1, 12, 8).scale(.17, .22, .44),
    new ConeGeometry(.24, .43, 4).rotateX(Math.PI / 2).scale(.21, 1, 1).translate(0, 0, -.56),
    new ConeGeometry(.15, .22, 4).scale(.34, 1, 1).translate(0, .19, -.08),
  ];
  const geometry = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  return geometry;
}

export function addPondFish(scene) {
  const { x, z, radiusX, radiusZ, waterLevel, depth, fish } = WOOD.pond;
  const { schools, fishPerSchool, largeFish, schoolSpeed, largeSpeed } = fish;
  const count = schools * fishPerSchool + largeFish;
  if (!count) return () => {};

  const time = { value: 0 };
  const material = new MeshStandardMaterial({ roughness: .45, emissive: 0x9bc5b3, emissiveIntensity: .08 });
  material.onBeforeCompile = shader => {
    shader.uniforms.fishTime = time;
    shader.vertexShader = 'uniform float fishTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float tail = smoothstep(.18, .78, -position.z);
      transformed.x += sin(fishTime * 10.0 + float(gl_InstanceID) * 1.7 + position.z * 4.0) * tail * .20;
    `);
  };
  const mesh = new InstancedMesh(fishGeometry(), material, count);
  mesh.name = 'Woods pond fish';
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  scene.add(mesh);

  const random = createRandom(WOOD.seed + 523);
  const color = new Color();
  const schoolsPalette = [0xb6ddc4, 0xa5cbd4, 0xc6d79b];
  const largePalette = [0xb4925d, 0x86a787, 0xb37b66];
  const routes = [];
  let instance = 0;

  for (let i = 0; i < schools; i++) {
    // A spiral evenly covers the central basin as well as the shallower edges.
    const angle = i * 2.399963;
    const reach = .68 * Math.sqrt((i + .5) / schools);
    const members = [];
    for (let j = 0; j < fishPerSchool; j++) {
      members.push({
        forward: random(-1.05, 1.05), side: random(-.66, .66), height: random(-.19, .19),
        phase: random(0, TAU), size: random(.14, .24),
      });
      mesh.setColorAt(instance++, color.set(schoolsPalette[i % schoolsPalette.length]).offsetHSL(0, 0, random(-.08, .08)));
    }
    routes.push({
      x: x + Math.cos(angle) * reach * radiusX, z: z + Math.sin(angle) * reach * radiusZ,
      rx: radiusX * .13, rz: radiusZ * .11, depth: random(.27, .45),
      pace: schoolSpeed * random(.85, 1.15) / (radiusX * .13), phase: random(0, TAU), members,
    });
  }

  for (let i = 0; i < largeFish; i++) {
    const reach = .22 + .43 * (i + random(.2, .8)) / largeFish;
    routes.push({
      x, z, rx: radiusX * reach, rz: radiusZ * reach, depth: random(.58, .76),
      pace: largeSpeed * (i % 2 ? -1 : 1) / (radiusX * reach), phase: (i + .5) * TAU / largeFish,
      members: [{ forward: 0, side: 0, height: 0, phase: random(0, TAU), size: random(.68, 1.13) }],
    });
    mesh.setColorAt(instance++, color.set(largePalette[i % largePalette.length]));
  }

  const pose = new Object3D();
  return elapsed => {
    time.value = elapsed;
    let index = 0;
    for (const route of routes) {
      const angle = route.phase + elapsed * route.pace;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const heading = Math.atan2(-route.rx * sin, route.rz * cos) + (route.pace < 0 ? Math.PI : 0);
      const dx = Math.sin(heading), dz = Math.cos(heading);
      const cx = route.x + route.rx * cos, cz = route.z + route.rz * sin;
      const y = waterLevel - depth * (route.depth + .04 * Math.sin(angle * 2));
      for (const member of route.members) {
        const ripple = Math.sin(elapsed * 2 + member.phase);
        const side = member.side + ripple * .08;
        pose.position.set(cx + dx * member.forward + dz * side, y + member.height + ripple * .065,
          cz + dz * member.forward - dx * side);
        pose.rotation.y = heading + ripple * .065;
        pose.scale.setScalar(member.size);
        pose.updateMatrix();
        mesh.setMatrixAt(index++, pose.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
}
