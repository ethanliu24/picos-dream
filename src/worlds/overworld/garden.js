// The garden is planted once. Repeated shapes share one draw per batch.
import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute,
  IcosahedronGeometry, InstancedMesh, MathUtils, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, ShaderMaterial, Vector3, Object3D, Points, PointsMaterial,
  SphereGeometry, UniformsLib, UniformsUtils,
} from 'three';
import { OVERWORLD } from './settings.js';
import { floorHeight, islandEdge, islandPoint } from './terrain.js';

export function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function batch(parent, geometry, capacity, options = {}) {
  const mesh = new InstancedMesh(geometry, new MeshStandardMaterial({ roughness: 0.86, ...options }), capacity);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.count = 0;
  parent.add(mesh);
  const pose = new Object3D();
  const tint = new Color();
  return (x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0) => {
    pose.position.set(x, y, z);
    pose.scale.set(sx, sy, sz);
    pose.rotation.set(rx, ry, rz);
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count, pose.matrix);
    mesh.setColorAt(mesh.count++, tint.set(color));
  };
}

export function dressCottage(cottage) {
  const random = seededRandom(428);
  const box = batch(cottage, new BoxGeometry(1, 1, 1), 300);
  const oval = batch(cottage, new SphereGeometry(1, 10, 7), 180);
  const slate = [0x305a81, 0x3a7193, 0x476f97, 0x537fa4, 0x376488];
  // Individual lapped slates follow the pitch of the swept gable.
  for (const side of [-1, 1]) {
    for (let row = 0; row < 6; row++) {
      const x = 0.15 + row * 0.39;
      const y = 3.73 - 0.79 * x + 0.026 * x * x;
      for (let tile = 0; tile < 10; tile++) {
        const z = -1.56 + tile * 0.345 + (row % 2) * 0.07;
        box(side * x, y + random() * 0.022, z, 0.56, 0.1, 0.333,
          slate[Math.floor(random() * slate.length)], 0, 0, -side * 0.62);
      }
    }
    box(side * 1.08, 2.89, 1.705, 2.67, 0.12, 0.14, 0xabcac6, 0, 0, -side * 0.61);
    box(side * 1.91, 1.09, 1.412, 0.13, 2.12, 0.11, 0x405e75);
    box(side * 1.31, 0.86, 1.56, 0.97, 0.17, 0.28, 0x9c6956);
    for (const offset of [-0.51, 0.51]) {
      const shutter = side * 1.28 + offset;
      for (let slat = 0; slat < 5; slat++) {
        box(shutter, 1.03 + slat * 0.14, 1.47, 0.18, 0.115, 0.065, 0x476983, -0.1);
      }
    }
    for (let i = 0; i < 18; i++) {
      const px = side * 1.31 + (random() - 0.5) * 0.87;
      oval(px, 0.98, 1.6, 0.11, 0.1, 0.1, 0x418574);
      oval(px, 1.05 + random() * 0.05, 1.63, 0.051, 0.047, 0.048, i % 3 ? 0xe8a6b8 : 0xffd591);
    }
  }
  // Individual foundation stones and the climbing vine give the facade a human scale.
  for (let i = 0; i < 18; i++) {
    const x = -1.93 + i * 0.225;
    if (Math.abs(x) > 0.52) oval(x, 0.13, 1.40, 0.15, 0.12 + random() * 0.06, 0.12, 0x8a9797);
  }
  for (let i = 0; i < 62; i++) {
    const t = i / 61;
    const x = -1.9 + 0.17 * Math.sin(t * 8) + 1.35 * t ** 4;
    oval(x + 0.06 * Math.sin(i * 2), 0.25 + t * 1.83, 1.53,
      0.068, 0.097, 0.026, i % 3 ? 0x659579 : 0x86a77e, 0, 0, Math.sin(i) * 0.8);
  }
  for (let i = 0; i < 9; i++) {
    box(0, 3.72, -1.54 + i * 0.38, 0.21, 0.15, 0.4, 0x6496a9);
  }
  // A lit round attic window inset into the blue gable.
  oval(0, 2.58, 1.674, 0.32, 0.32, 0.065, 0xb6d0c4);
  oval(0, 2.58, 1.732, 0.242, 0.242, 0.035, 0xffc368);
  box(0, 2.58, 1.768, 0.037, 0.48, 0.022, 0x916f57);
  box(0, 2.58, 1.768, 0.48, 0.037, 0.022, 0x916f57);
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.14;
    box(x, 0.68, 1.488, 0.008, 1.18 - Math.abs(x) * 0.65, 0.018, 0x543b3d);
  }
  oval(0.26, 0.75, 1.515, 0.052, 0.052, 0.065, 0xe8ba64);
  box(-1.03, 3.51, -0.75, 0.55, 0.13, 0.55, 0x9e8190);
}

function pathDistance(x, z, { fromX, fromZ, dx, dz, length }) {
  const along = MathUtils.clamp(((x - fromX) * dx + (z - fromZ) * dz) / (length * length), 0, 1);
  return Math.hypot(x - fromX - along * dx, z - fromZ - along * dz);
}

function plantMeadow(scene, paths, landmarks, random) {
  const samples = OVERWORLD.garden.grassSamples;
  if (!samples) return () => {};
  const { fernPatches, mushroomPatches, crystalPatches, lanterns, benches } = OVERWORLD.decorations;
  const clearings = [
    ...fernPatches.map(point => [point, 1.04]),
    ...mushroomPatches.map(point => [point, 0.85]),
    ...crystalPatches.map(point => [point, 0.68]),
    ...lanterns.map(point => [point, 0.40]),
    ...benches.map(point => [point, 0.88]),
  ].map(([[x, z], radius]) => [...islandPoint(x, z), radius * radius]);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([
    -0.5,0,0, 0.5,0,0, -0.32,0.55,0.08, 0.32,0.55,0.08, 0,1,0.22,
  ], 3));
  geometry.setIndex([0,1,2, 2,1,3, 2,3,4]);
  const time = { value: 0 };
  const walker = { value: new Vector3() };
  const material = new ShaderMaterial({
    uniforms: { ...UniformsUtils.clone(UniformsLib.fog), time, walker },
    fog: true,
    side: DoubleSide,
    vertexShader: `
      uniform float time;
      uniform vec3 walker;
      varying vec3 pigment;
      #include <fog_pars_vertex>
      void main() {
        vec3 root = instanceMatrix[3].xyz;
        vec3 p = (instanceMatrix * vec4(position,1.0)).xyz;
        float tip = position.y * position.y;
        float breeze = 0.6 * sin(root.x * 1.2 + root.z * 0.66 + time * 1.55)
                     + 0.4 * sin(root.z * 2.1 - time * 1.14);
        p.xz += vec2(0.12,0.052) * (0.55 + breeze) * tip;
        vec2 away = root.xz - walker.xz;
        float distanceToSpirit = length(away);
        float brush = (1.0 - smoothstep(0.0,0.72,distanceToSpirit))
                    * (1.0 - smoothstep(0.42,1.0,abs(walker.y-root.y)));
        p.xz += away / max(distanceToSpirit,0.01) * brush * tip * 0.19;
        p.y -= brush * tip * 0.1;
        vec3 rootTint = mix(vec3(0.075,0.29,0.28),vec3(0.16,0.38,0.31),instanceColor.r);
        vec3 tipTint = mix(vec3(0.41,0.72,0.48),vec3(0.96,0.53,0.72),instanceColor.g);
        pigment = mix(rootTint,tipTint,smoothstep(0.03,1.0,position.y));
        pigment += vec3(0.10,0.075,0.03) * tip * (0.45 + 0.4*breeze);
        vec4 mvPosition = modelViewMatrix * vec4(p,1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 pigment;
      #include <fog_pars_fragment>
      void main() {
        gl_FragColor = vec4(pigment,1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const pose = new Object3D();
  const tint = new Color();
  // Bound the grass in sectors so nearby views can cull the far side of the island.
  const sectorCount = 6;
  const sectorAngle = Math.PI * 2 / sectorCount;
  for (let sector = 0; sector < sectorCount; sector++) {
    const capacity = Math.floor((sector + 1) * samples / sectorCount) - Math.floor(sector * samples / sectorCount);
    if (!capacity) continue;

    const grass = new InstancedMesh(geometry, material, capacity);
    grass.count = 0;
    for (let i = 0; i < capacity; i++) {
      const [x, z] = islandEdge((sector + random()) * sectorAngle, Math.sqrt(random()) * 0.996);
      if ((x < -1.65 && x > -5.75 && z < -2.24 && z > -5.18) || Math.hypot(x + 0.15, z - 0.05) < 1.11) continue;
      if (landmarks.some(({ root, radius }) => Math.hypot(x - root.position.x, z - root.position.z) < radius)) continue;
      const swale = 0.5 + 0.25 * Math.sin(x * 0.86 + z * 0.47) + 0.25 * Math.sin(z * 1.12 - x * 0.25);
      let trail = Infinity;
      for (const path of paths) trail = Math.min(trail, pathDistance(x, z, path));
      const pathScale = 0.22 + 0.78 * MathUtils.smoothstep(trail, 0.15, 0.85);
      let clearingScale = 1;
      for (const [cx, cz, radiusSquared] of clearings) {
        const distanceSquared = (x - cx) ** 2 + (z - cz) ** 2;
        if (distanceSquared < radiusSquared) {
          clearingScale = Math.min(clearingScale, 0.26 + 0.74 * MathUtils.smoothstep(distanceSquared / radiusSquared, 0.36, 1));
        }
      }
      const height = (0.15 + random() * 0.24 + swale * 0.13) * Math.min(pathScale, clearingScale);
      pose.position.set(x, floorHeight(x, z) - 0.01, z);
      pose.rotation.y = random() * Math.PI * 2;
      pose.scale.set(0.026 + height * 0.05, height, height * 0.72);
      pose.updateMatrix();
      grass.setMatrixAt(grass.count, pose.matrix);
      tint.setRGB(random(), MathUtils.smoothstep(swale + random() * 0.26, 0.78, 1.17), 0);
      grass.setColorAt(grass.count++, tint);
    }
    if (!grass.count) continue;
    grass.computeBoundingSphere();
    grass.boundingSphere.radius += 0.35;
    scene.add(grass);
  }
  return (elapsed, position) => { time.value = elapsed; walker.value.copy(position); };
}

function plantGlassTrees(scene, random) {
  const trees = [
    [5.8, -3.4, 3.35, -0.48], [-6.35, -1.7, 2.9, 0.32], [0.45, -5.5, 1.95, 0.34],
    ...OVERWORLD.garden.outerTrees.map(([x, z, height, lean]) => [...islandPoint(x, z), height, lean]),
  ];
  const crownCount = 8;
  const glass = new MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.17, transmission: 0.78, thickness: 0.53,
    ior: 1.36, clearcoat: 0.8, iridescence: 0.64, envMapIntensity: 0.95,
  });
  const crowns = new InstancedMesh(new SphereGeometry(1, 20, 12), glass, trees.length * crownCount);
  const bark = new MeshStandardMaterial({ color: 0xe8d5db, roughness: 0.68 });
  const pose = new Object3D(), tint = new Color();
  const palette = [0xa2dcca,0xadc9ec,0xe6b8d9,0xbab0ee];
  crowns.count = 0;
  for (const [x,z,height,lean] of trees) {
    const y = floorHeight(x,z);
    // A continuous tapered trunk, with a bend that carries through the crown.
    const trunk = new CylinderGeometry(0.048,height*0.053,height,16,10);
    const vertices = trunk.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const t = vertices.getY(i)/height + 0.5;
      vertices.setX(i, vertices.getX(i) + lean*t*t);
      vertices.setZ(i, vertices.getZ(i) + Math.sin(t*Math.PI)*0.13);
    }
    trunk.computeVertexNormals();
    const wood = new Mesh(trunk,bark);
    wood.position.set(x,y+height/2,z);
    wood.castShadow = true;
    scene.add(wood);
    for (let i = 0; i < crownCount; i++) {
      const a = i*2.4, r = 0.24*height*Math.sqrt(i/(crownCount - 1));
      const w = height * (i ? 0.14+random()*0.095 : 0.29);
      pose.position.set(x+lean+Math.cos(a)*r,y+height-r*0.65+random()*0.13,z+Math.sin(a)*r);
      pose.scale.set(w*1.12,w*(0.88+random()*0.20),w);
      pose.updateMatrix();
      crowns.setMatrixAt(crowns.count,pose.matrix);
      crowns.setColorAt(crowns.count++,tint.set(palette[(i+Math.floor(height))%palette.length]));
    }
  }
  scene.add(crowns);
}

export function plantGarden(scene, { fountain, chimes }) {
  const random = seededRandom(8072);
  const { pathStoneSpacing, rimRocks, motes: moteCount } = OVERWORLD.garden;
  const west = fountain.root.position;
  const east = chimes.root.position;
  const routes = [
    [[0.55, 4.1], [-2.05, 0.45], [-3.85, -2.1]],
    [[0.65, 4.1], [3.15, 0.4], [3.6, -1.35]],
    [[-1.25, 3], [west.x * 0.61, west.z + 0.64], [west.x + fountain.radius + 0.17, west.z]],
    [[2.48, 2.95], [east.x * 0.61, east.z + 1.43], [east.x - chimes.radius - 0.24, east.z + 0.12]],
  ];
  const paths = routes.flatMap((route, routeIndex) => route.slice(1).map(([x, z], i) => {
    const [fromX, fromZ] = route[i];
    const dx = x - fromX;
    const dz = z - fromZ;
    const length = Math.hypot(dx, dz);
    return { fromX, fromZ, dx, dz, length, stones: routeIndex !== 1 && length > 0 ? Math.ceil(length / pathStoneSpacing) : 0 };
  }).filter(path => path.length > 0));
  const stoneCount = paths.reduce((total, path) => total + path.stones, 0);
  const flowers = [
    [-4, -1.5], [2.4, -2.2], [5.2, 0.8], [-4.3, 2.1], [1.3, 2.8], [-0.8, -3.8],
    [west.x - 1.12, west.z - 0.37], [west.x + 0.1, west.z - 1.38],
    [east.x - 1.52, east.z + 0.9], islandPoint(0.28, -0.73),
  ];
  const flowersPerPatch = 11;
  const flowerCount = flowers.length * flowersPerPatch;
  const leaf = batch(scene, new SphereGeometry(1, 8, 5), flowerCount * 4);
  const rock = batch(scene, new IcosahedronGeometry(1, 1), rimRocks + stoneCount);
  const stem = batch(scene, new CylinderGeometry(0.6, 1, 1, 8), flowerCount + Math.ceil(rimRocks / 3));
  const swayGrass = plantMeadow(scene, paths, [fountain, chimes], random);
  plantGlassTrees(scene, random);
  const pick = palette => palette[Math.floor(random() * palette.length)];
  function branch(x, y, z, dx, dy, dz, radius, color) {
    const length = Math.hypot(dx, dy, dz);
    stem(x + dx / 2, y + dy / 2, z + dz / 2, radius, length, radius, color,
      Math.atan2(dz, dy), 0, -Math.asin(dx / length));
  }
  // Small groups of pale flowers rise through the long grass.
  for (const [cx, cz] of flowers) {
    for (let i = 0; i < flowersPerPatch; i++) {
      const x=cx+(random()-0.5)*1.3, z=cz+(random()-0.5)*0.9;
      const y=floorHeight(x,z), h=0.19+random()*0.2;
      stem(x,y+h/2,z,0.008,h,0.008,0x8cb39e);
      const color=pick([0xf6d6e6,0xf6e3bb,0xd9d8fa]);
      for (let k=0; k<4; k++) {
        const a=k*Math.PI/2+i;
        leaf(x+Math.cos(a)*0.025,y+h,z+Math.sin(a)*0.025,0.037,0.029,0.022,color,0,-a);
      }
    }
  }

  // Sink the stones into the trail so the spirit can glide over them.
  for (const { fromX, fromZ, dx, dz, stones } of paths) {
    for (let i = 0; i < stones; i++) {
      const t = (i + 0.5) / stones;
      const x = fromX + dx * t + random() * 0.18 - 0.09;
      const z = fromZ + dz * t + random() * 0.18 - 0.09;
      rock(x, floorHeight(x, z) - 0.015, z, 0.30 + random() * 0.09, 0.078, 0.23,
        pick([0xb3aa96, 0xc1bba7, 0x959d94]), 0, t * 3);
    }
  }

  // Rim boulders and hanging rootlets follow the same silhouette as the safe edge.
  for (let i = 0; i < rimRocks; i++) {
    const angle = i * Math.PI * 2 / rimRocks;
    const [x, z] = islandEdge(angle);
    const y = floorHeight(x, z);
    const depth = 0.7 + random() * 1.1;
    rock(x * 0.98, y - depth - 0.25, z * 0.98, 0.55, depth, 0.63,
      pick([0x616582, 0x797590, 0x466c75]), 0.12, angle);
    if (i % 3 === 0) branch(x, y - 0.1, z, -0.18 * Math.cos(angle), -1 - random(), -0.19, 0.07, 0x765f69);
  }

  const motePositions = [];
  for (let i = 0; i < moteCount; i++) {
    const [x, z] = islandEdge(random() * Math.PI * 2, Math.sqrt(random()) * 0.94);
    motePositions.push(x, floorHeight(x, z) + random() ** 2 * 3 + 0.25, z);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(motePositions, 3));
  const motes = new Points(geometry, new PointsMaterial({ color: 0xffe0a4, size: 0.024 }));
  scene.add(motes);
  return (elapsed, position) => {
    swayGrass(elapsed, position);
    motes.position.set(0.28 * Math.sin(elapsed * 0.22), 0.14 * Math.sin(elapsed * 0.67), 0.19 * Math.cos(elapsed * 0.28));
  };
}
