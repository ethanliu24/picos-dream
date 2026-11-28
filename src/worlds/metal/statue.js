import {
  CatmullRomCurve3, Color, Float32BufferAttribute, LatheGeometry, Mesh, MeshStandardMaterial,
  Object3D, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAVE } from './settings.js';
import { floorHeight } from './terrain.js';

// Model units run from the foot of the lotus throne to the topknot at y = 4.
export function buildStatue(scene) {
  const { x, z, yOffset, height, yaw, gold, emission, spillRadius } = CAVE.statue;
  const parts = [];
  const form = new Object3D();
  const sphere = new SphereGeometry(1, 24, 16);
  function carve(shape, position, scale, rotation = [0, 0, 0], shade = 1) {
    form.position.set(...position);
    form.scale.set(...scale);
    form.rotation.set(...rotation);
    form.updateMatrix();
    const piece = shape.clone().applyMatrix4(form.matrix);
    const colors = new Float32Array(piece.attributes.position.count * 3).fill(shade);
    piece.setAttribute('color', new Float32BufferAttribute(colors, 3));
    parts.push(piece);
  }
  function turned(profile) {
    return new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 48);
  }
  function ridge(points, radius, shade) {
    const curve = new CatmullRomCurve3(points.map(p => new Vector3(...p)));
    carve(new TubeGeometry(curve, 20, radius, 8, false), [0,0,0], [1,1,1], undefined, shade);
  }

  carve(turned([[0,-0.12],[1.43,-0.12],[1.43,0.13],[1.27,0.19],[1.2,0.31],
    [1.35,0.42],[1.32,0.51],[0,0.51]]), [0,0,0], [1,1,0.79], undefined, 0.57);
  for (let i = 0; i < 22; i++) {
    const a = i * Math.PI / 11;
    carve(sphere, [1.23*Math.sin(a),0.34,0.95*Math.cos(a)], [0.2,0.21,0.1], [0,a,0], 0.87);
  }

  // Folded legs, a fitted robe, and hands resting palm-up in meditation.
  for (const side of [-1,1]) {
    carve(sphere, [side*0.57,0.82,0.16], [0.83,0.32,0.49], [0,side*0.23,side*0.09]);
    carve(sphere, [side*0.35,0.85,0.52], [0.69,0.18,0.22], [0,-side*0.25,side*0.18], 0.84);
  }
  carve(turned([[0,0.83],[0.69,0.88],[0.65,1.15],[0.51,1.55],[0.61,1.99],
    [0.72,2.22],[0.66,2.34],[0.34,2.42],[0.22,2.48]]), [0,0,0], [1,1,0.73]);
  for (const side of [-1,1]) {
    carve(sphere, [side*0.65,1.93,0.02], [0.23,0.52,0.26], [0,0,side*0.15]);
    ridge([[side*0.71,1.59,0.03],[side*0.7,1.42,0.16],[side*0.43,1.27,0.43],
      [side*0.18,1.24,0.51]], 0.14, 0.93);
    carve(sphere, [side*0.095,1.24+side*0.045,0.54], [0.23,0.095,0.16]);
  }
  for (let i = 0; i < 3; i++) {
    const y = i * 0.085;
    ridge([[-0.53,2.34-y,0.25],[-0.33,2.14-y,0.42],[0,1.9-y,0.43],
      [0.32,1.79-y,0.34],[0.55,1.82-y,0.16]], 0.027, 0.74);
  }

  carve(sphere, [0,2.49,0], [0.23,0.3,0.22]);
  carve(sphere, [0,2.99,0.035], [0.46,0.56,0.4]);
  carve(sphere, [0,3.32,-0.025], [0.465,0.37,0.41], undefined, 0.68);
  carve(sphere, [0,3.65,-0.035], [0.225,0.22,0.21], undefined, 0.73);
  carve(sphere, [0,3.88,-0.035], [0.085,0.12,0.085]);
  for (const side of [-1,1]) {
    carve(sphere, [side*0.448,2.92,0.02], [0.089,0.237,0.095]);
    ridge([[side*0.07,3.04,0.426],[side*0.19,3.015,0.402],[side*0.31,3.055,0.332]], 0.014, 0.32);
  }
  carve(sphere, [0,2.99,0.412], [0.067,0.139,0.08]);
  ridge([[-0.13,2.83,0.39],[0,2.816,0.428],[0.13,2.83,0.39]], 0.014, 0.46);
  carve(new TorusGeometry(0.81,0.042,10,72), [0,3.04,-0.45], [1,1,1]);

  const material = new MeshStandardMaterial({
    color: gold, vertexColors: true, metalness: 0.78, roughness: 0.28,
    emissive: gold, emissiveIntensity: emission,
  });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;');
  };
  const statue = new Mesh(mergeGeometries(parts), material);
  statue.name = 'Golden Buddha';
  statue.scale.setScalar(height / 4);
  statue.position.set(x, floorHeight(x, z) + yOffset, z);
  statue.rotation.y = yaw;
  scene.add(statue);
  return { x, z, radius: spillRadius, tint: new Color(gold), intensity: emission };
}
