import {
  AdditiveBlending, Color, DynamicDrawUsage, InstancedMesh, MathUtils, MeshBasicMaterial,
  Object3D, PlaneGeometry, SphereGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getGlowTexture } from '../../shared/helpers/assets.js';
import { createRandom } from '../../shared/helpers/random.js';
import { fireStyle } from './settings.js';

function lotusCup() {
  const petals = [];
  for (let j = 0; j < 7; j++) {
    const angle = j * Math.PI * 2 / 7;
    const petal = new SphereGeometry(1,8,5);
    petal.scale(.09,.06,.17).rotateX(-.44).rotateY(angle);
    petal.translate(.13*Math.sin(angle),.06,.13*Math.cos(angle));
    petals.push(petal);
  }
  const cup = mergeGeometries(petals);
  for (const petal of petals) petal.dispose();
  return cup;
}

export function createCandleBoats(scene, { near, far, center, width, height }) {
  const cfg = fireStyle.river;
  const length = near - far;
  const count = Math.max(1, Math.round(length / cfg.spacing));
  const spacing = length / count;
  const lamps = Array.from({length: count}, () => new Vector3());
  const boats = Array.from({length: count}, () => ({ lap: -1 }));
  const transform = new Object3D();

  function instances(geometry, material) {
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  }

  const cups = instances(lotusCup(), new MeshBasicMaterial({ color: cfg.paper }));
  const flames = instances(new SphereGeometry(1,8,6), new MeshBasicMaterial({
    color: new Color(cfg.flame).multiplyScalar(fireStyle.glow.candles),
  }));
  const glow = new MeshBasicMaterial({ map: getGlowTexture(), color: cfg.reflection,
    opacity: cfg.haloOpacity, blending: AdditiveBlending, transparent: true, depthWrite: false });
  glow.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(0.,0.,0.,1.);
      mvPosition.xy += position.xy * length(instanceMatrix[0].xyz);
      gl_Position = projectionMatrix * mvPosition;`);
  };
  const halos = instances(new PlaneGeometry(), glow);
  const travel = { value: 0 };

  function update(time) {
    const distance = time * cfg.boatSpeed;
    travel.value = MathUtils.euclideanModulo(distance, length);
    for (let i = 0; i < count; i++) {
      const along = i * spacing + distance;
      const lap = Math.floor(along / length);
      const boat = boats[i];
      if (boat.lap !== lap) {
        // Reuse the outgoing cup at the headwater with a fresh drift pattern.
        const random = createRandom(fireStyle.seed + i * 7919 + lap * 193);
        boat.lap = lap;
        boat.lane = random(-cfg.laneSpread,cfg.laneSpread);
        boat.amplitude = random(...cfg.swayRange);
        boat.frequency = random(...cfg.swaySpeed);
        boat.phase = random(0,Math.PI*2);
      }
      const phase = time * boat.frequency + boat.phase;
      const z = near - MathUtils.euclideanModulo(along,length);
      const u = MathUtils.clamp(boat.lane + boat.amplitude * (.72*Math.sin(phase) + .28*Math.sin(phase*1.73)), -.78, .78);
      const x = center(z) + width(z)*u;
      const y = height(x,z,u,time);
      const flicker = 1 + cfg.flicker * Math.sin(time*cfg.flickerSpeed + boat.phase);
      lamps[i].set(x,z,flicker);
      transform.position.set(x,y,z);
      transform.rotation.set(0,boat.phase + .18*Math.sin(phase),0);
      transform.scale.setScalar(1);
      transform.updateMatrix();
      cups.setMatrixAt(i,transform.matrix);
      transform.position.y += .16;
      transform.scale.set(.067,.13*flicker,.067);
      transform.updateMatrix();
      flames.setMatrixAt(i,transform.matrix);
      transform.scale.setScalar(cfg.haloSize*flicker);
      transform.updateMatrix();
      halos.setMatrixAt(i,transform.matrix);
    }
    for (const mesh of [cups,flames,halos]) mesh.instanceMatrix.needsUpdate = true;
  }

  update(0);
  return { update, lamps, spacing, travel };
}
