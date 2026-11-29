import {
  AdditiveBlending, BackSide, BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, Float32BufferAttribute,
  FogExp2, InstancedMesh, Object3D, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, PointLight, Points, ShaderMaterial, SphereGeometry, Vector2,
} from 'three';
import { growAncientTree } from './ancient-tree.js';
import { createBatches, forestRandom, TAU } from './forms.js';
import { plantForest } from './undergrowth.js';

import { WOOD, approachStops, groveCentres, trailDistance } from './settings.js';
import { addMist } from './mist.js';
import { addPond, floorHeight } from './pond.js';
import { createRoamer } from './roaming.js';
import { createRandom } from '../../shared/helpers/random.js';
import { addWildlife } from './wildlife.js';

const noise = `
  float hash(vec2 p) {
    vec3 v = fract(vec3(p.xyx) * .1031);
    v += dot(v, v.yzx + 33.33);
    return fract((v.x + v.y) * v.z);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }`;

function forestFloor(scene, time) {
  // Paint soft contact and canopy shadows once, at the actual plant positions.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const edge = WOOD.radius + WOOD.apron;
  const south = WOOD.pond.southBound + WOOD.apron;
  const width = 2 * edge;
  const length = edge + south;
  ctx.translate(canvas.width / 2, canvas.height * edge / length);
  ctx.scale(canvas.width / width, canvas.height / length);
  const stamp = document.createElement('canvas');
  stamp.width = stamp.height = 64;
  const brush = stamp.getContext('2d');
  const penumbra = brush.createRadialGradient(32, 32, 1, 32, 32, 32);
  penumbra.addColorStop(0, '#18333c');
  penumbra.addColorStop(.46, '#18333cb0');
  penumbra.addColorStop(1, '#18333c00');
  brush.fillStyle = penumbra;
  brush.fillRect(0, 0, 64, 64);
  function shade(x, z, rx, rz, opacity) {
    ctx.globalAlpha = opacity;
    ctx.drawImage(stamp, x - rx, z - rz, 2 * rx, 2 * rz);
  }
  shade(-1.04, -1.17, .44, .32, .78);
  shade(-1.9, -1.42, .35, .52, .77);
  shade(-2.45, -2.96, 1.03, .51, .71);
  shade(.38, -5.5, 3.28, 2.21, .79);
  const material = new MeshStandardMaterial({ map: new CanvasTexture(canvas), roughness: .94 });
  material.onBeforeCompile = shader => {
    shader.uniforms.trailWidth = { value: WOOD.trail.width };
    shader.uniforms.trailTint = { value: WOOD.trail.strength };
    shader.vertexShader = 'attribute float pathDistance; varying float trailGap; varying vec2 floorPoint;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nfloorPoint = position.xz; trailGap = pathDistance;');
    shader.fragmentShader = 'uniform float trailWidth, trailTint; varying float trailGap; varying vec2 floorPoint;\n' + noise + '\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = floorPoint;
      float moss = .56*noise2(p*.45)+.29*noise2(p*1.7)+.15*noise2(p*6.);
      float leaves = noise2(p*4.5)*.65 + noise2(p*1.5)*.35;
      float path = abs(p.x-.46*sin(p.y*.84)-.32*sin(p.y*1.44));
      float clearing = min(length((p-vec2(.10,-1.38))*vec2(.91,1.03))-1.5,
          max(path-.68, max(-p.y-2.,p.y-8.)));
      float bank = smoothstep(-.36,.75,clearing+(moss-.5)*1.9);
      vec3 grass = mix(vec3(.012,.079,.063),vec3(.096,.27,.102),smoothstep(.20,.78,moss));
      vec3 trail = mix(vec3(.134,.096,.067),vec3(.35,.30,.169),moss);
      float outerTrail = (1.-smoothstep(trailWidth*.4,max(.001,trailWidth),trailGap+(moss-.5)*1.2))
        * smoothstep(6.,10.,length(p));
      vec3 col = mix(trail,grass,bank*(1.-outerTrail*trailTint));
      float sun = smoothstep(.46,.74,.53*noise2(p*.72)+.29*noise2(p*1.8)+.18*noise2(p*4.3));
      col *= .77+.32*moss;
      col += sun * vec3(.14,.14,.052);
      float grit=noise2(p*18.)*.65+noise2(p*57.)*.35;
      col *= .79 + .40*grit;
      col += smoothstep(.71,.85,grit)*vec3(.044,.049,.026);
      col += smoothstep(.68,.85,leaves) * vec3(.042,.041,.013);
      float sunPool=exp(-dot(p-vec2(-.5,-1.4),p-vec2(-.5,-1.4))*.13);
      col *= mix(.76,1.16,sunPool);
      float trunkShadow = smoothstep(.84,3.5,length((p-vec2(.20,-5.42))*vec2(.93,.82)));
      col *= mix(.42,1.,trunkShadow);
      // Settle the characters and work area into the dappled ground.
      col *= .51+.49*smoothstep(.0,.43,length((p-vec2(-1.04,-1.17))*vec2(.82,1.2)));
      col *= .71+.29*smoothstep(.25,.81,length(p-vec2(1.18,-1.65)));
      diffuseColor.rgb *= col;`);
  };
  const floor = new PlaneGeometry(width, length, Math.ceil(width / 1.25), Math.ceil(length / 1.25))
    .rotateX(-Math.PI / 2).translate(0, 0, (south - edge) / 2);
  const verticesOnFloor = floor.attributes.position;
  const distances = new Float32Array(verticesOnFloor.count);
  for (let i = 0; i < distances.length; i++) {
    const x = verticesOnFloor.getX(i), z = verticesOnFloor.getZ(i);
    distances[i] = trailDistance(x, z);
    verticesOnFloor.setY(i, floorHeight(x, z) - .018);
  }
  floor.computeVertexNormals();
  floor.setAttribute('pathDistance', new Float32BufferAttribute(distances, 1));
  scene.add(new Mesh(floor, material));

  const random = forestRandom(301);
  const vertices = [], colors = [], indices = [];
  for (let i = 0; i < 7; i++) {
    const a = random() * TAU, x = (random() - 0.5) * 0.4, z = (random() - 0.5) * 0.4;
    const h = 0.12 + random() * 0.22, w = 0.016 + random() * 0.014;
    const s = Math.sin(a), c = Math.cos(a), k = vertices.length / 3;
    vertices.push(x - c * w, 0, z + s * w, x + c * w, 0, z - s * w, x + s * 0.06 - c * w, h * 0.64, z + c * 0.06 + s * w,
      x + s * 0.06 + c * w, h * 0.64, z + c * 0.06 - s * w, x + s * 0.16, h, z + c * 0.16);
    colors.push(.29, .40, .32, .29, .40, .32, .67, .83, .57, .67, .83, .57, .99, 1, .73);
    indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3, k + 2, k + 4, k + 3);
  }
  const blades = new BufferGeometry();
  blades.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  blades.setAttribute('color', new Float32BufferAttribute(colors, 3));
  blades.setIndex(indices);
  blades.computeVertexNormals();
  const grass = new MeshStandardMaterial({ side: DoubleSide, vertexColors: true });
  grass.onBeforeCompile = shader => {
    shader.uniforms.forestTime = time;
    shader.vertexShader = 'uniform float forestTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec2 root=instanceMatrix[3].xz;
      float breeze=sin(forestTime*1.22+dot(root,vec2(.45,.72)))+.37*sin(forestTime*2.1+root.x);
      transformed.x += position.y*position.y*.48*breeze;
    `);
  };
  const batches = createBatches(scene);
  const pebbles = new SphereGeometry(1, 7, 4);
  const pebbleMat = new MeshStandardMaterial({ roughness: 0.98 });
  const grassPalette = [0x668e46, 0x589652, 0x438569, 0xa0a25c, 0x62956e];
  for (let i = 0; i < 1680; i++) {
    const a = random() * TAU, r = Math.sqrt(random()) * 21;
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    const path = Math.abs(x - 0.46 * Math.sin(z * .84) - .32 * Math.sin(z * 1.44));
    const isTrail = (z > -3 && z < 8 && path < 0.92) || Math.hypot(x, -1.38 - z) < 2.1;
    if (Math.abs(x) < 1.16 && z < -3 && z > -6.7) continue;
    if (z > 7 && trailDistance(x,z) < WOOD.trail.width) continue;
    if (isTrail) {
      if (i % 4 === 0) {
        const s = 0.024 + random() * 0.048;
        batches.place(pebbles, pebbleMat, i % 3 ? 0x94886b : 0xbda888, [x, 0, z], [s * 1.4, s * .37, s], [0, a, 0]);
      }
      continue;
    }
    const s = 0.5 + random() * 1.3;
    batches.place(blades, grass, grassPalette[i % grassPalette.length], [x, 0, z], [s, s, s], [0, a * 3, 0]);
  }
  // Worn, irregular steps lead from the footpath up to the warm hollow.
  for (const [x, z, w, d, yaw] of [[-.21, 3.63, .44, .22, .16], [.04, 3.01, .37, .22, -.22],
  [.11, 2.46, .48, .22, .18], [-.18, 1.84, .34, .20, -.10], [-.46, 1.25, .32, .18, .34],
  [-.16, -2.60, .43, .19, -.21], [.08, -3.02, .48, .23, .14], [-.06, -3.44, .50, .24, -.14],
  [.03, -3.83, .56, .26, .19]]) {
    batches.place(pebbles, pebbleMat, random() > .5 ? 0x929079 : 0xa59a7f, [x, .009, z], [w, .043, d], [0, yaw, 0]);
  }
  batches.finish();
  return shade;
}

function daylight(scene) {
  const light = WOOD.light;
  scene.fog = new FogExp2(light.fogColor, light.fogDensity);
  scene.background = scene.fog.color;
  const sky = new Mesh(new SphereGeometry(76, 24, 12), new ShaderMaterial({
    side: BackSide, depthWrite: false,
    vertexShader: `varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 dir; void main(){
      vec3 d=normalize(dir);
      vec3 sky=mix(vec3(.058,.205,.175),vec3(.35,.69,.58),smoothstep(-.1,.6,d.y));
      float sun=max(0.,dot(d,normalize(vec3(-.6,.48,-1.))));
      sky+=vec3(.55,.43,.16)*pow(sun,9.)*smoothstep(-.01,.25,d.y);
      gl_FragColor=vec4(sky,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  sky.renderOrder = -2;
  scene.add(sky, new HemisphereLight(light.sky, light.bounce, light.ambient));
  const sun = new DirectionalLight(light.sun, light.sunlight);
  sun.position.set(...light.direction);
  scene.add(sun);
  const hollowLight = new PointLight(light.hollow, light.hollowIntensity, light.hollowReach);
  hollowLight.position.set(-0.14, 0.86, -4.63);
  scene.add(hollowLight);

  // Soft ribbons have feathered edges and disappear at both ends of the shaft.
  const rays = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    vertexShader: `varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 st;void main(){
      float soft=pow(max(0.,sin(st.x*3.14159)),2.8)*sin(st.y*3.14159);
      gl_FragColor=vec4(.84,.91,.49,.084*soft*soft);
      #include <colorspace_fragment>
    }`,
  });
  const plane = new PlaneGeometry();
  for (const [x, y, z, w, h] of [[-3.6, 3.3, -2.0, 1.35, 8.8], [-2.75, 4.1, -3.3, 0.53, 9.5], [2.4, 4.1, -7, 1.8, 10], [-7.5, 3.9, -7, 2.5, 9], [6.5, 3.1, -4, 0.87, 7]]) {
    const beam = new Mesh(plane, rays);
    beam.position.set(x, y, z);
    beam.rotation.z = -0.40;
    beam.scale.set(w, h, 1);
    scene.add(beam);
  }
  return sky;
}

function forestLights(scene, glints, time) {
  const random = forestRandom(955);
  const positions = [], seeds = [];
  const particles = WOOD.particles;
  for (let i = 0; i < particles.count; i++) {
    positions.push(random()*2*particles.reach, .3+random()**1.6*particles.height, random()*2*particles.reach);
    seeds.push(random() * 109);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setAttribute('seed', new Float32BufferAttribute(seeds, 1));
  const height = { value: 720 };
  const dust = new Points(g, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { time, height, reach: { value: particles.reach }, speed: { value: particles.speed }, greenShare: { value: particles.greenShare } },
    vertexShader: `attribute float seed;uniform float time,height,reach,speed;varying float pulse;varying float hue;
      void main(){
        float t=time*speed;
        vec3 p=position+vec3(sin(t*.39+seed)*.39,sin(t*.73+seed*1.7)*.23,cos(t*.28+seed)*.32);
        vec2 offset=mod(p.xz-cameraPosition.xz+reach,2.*reach)-reach;
        p.xz=cameraPosition.xz+offset;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        hue=fract(seed);pulse=(.35+.65*pow(.5+.5*sin(seed+t*1.75),2.))*(1.-smoothstep(.7,1.,length(offset)/reach));
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(height*(.108+.08*hue)/max(.2,-mv.z),2.,39.);
      }`,
    fragmentShader: `uniform float greenShare; varying float pulse,hue;void main(){
      vec2 p=abs(gl_PointCoord*2.-1.);
      float r=length(p);
      float halo=exp(-r*r*5.)*.34;
      float core=exp(-r*r*69.);
      float star=exp(-min(p.x,p.y)*20.)*exp(-max(p.x,p.y)*4.);
      vec3 col=mix(vec3(.41,1.,.78),vec3(1.,.79,.31),step(greenShare,hue));
      gl_FragColor=vec4(col*(1.+core),pulse*(core+halo+star*.80)*(1.-smoothstep(.62,1.,r)));
      #include <colorspace_fragment>
    }`,
  }));
  const viewport = new Vector2();
  dust.onBeforeRender = renderer => { height.value = renderer.getDrawingBufferSize(viewport).y; };
  dust.frustumCulled = false;
  scene.add(dust);

  // A soft halo sits around each bright seed and selected mint-coloured caps.
  // These share one depth-tested draw regardless of the number of lanterns.
  const halos = new BufferGeometry();
  halos.setAttribute('position', new Float32BufferAttribute(glints.flatMap(p => p.slice(0, 3)), 3));
  halos.setAttribute('radius', new Float32BufferAttribute(glints.map(p => p[3]), 1));
  halos.setAttribute('color', new Float32BufferAttribute(glints.flatMap(p => new Color(p[4]).toArray()), 3));
  const lights = new Points(halos, new ShaderMaterial({
    transparent: true, depthWrite: false, vertexColors: true, blending: AdditiveBlending, uniforms: { height, time },
    vertexShader: `attribute float radius; uniform float height,time; varying vec3 tint;
      void main(){vec4 mv=modelViewMatrix*vec4(position,1.); mv.z+=radius*.25;
        gl_Position=projectionMatrix*mv;gl_PointSize=clamp(height*radius/max(.1,-mv.z),1.,156.);
        tint=color*(.9+.1*sin(time*1.2+position.x*9.))*(1.-smoothstep(12.,28.,-mv.z));}`,
    fragmentShader: `varying vec3 tint; void main(){
      vec2 p=abs(gl_PointCoord*2.-1.);float r=length(p);
      float halo=exp(-4.5*r*r)*.23;float core=exp(-46.*r*r)*.19;
      gl_FragColor=vec4(tint,(halo+core)*(1.-smoothstep(.73,1.,r)));
      #include <colorspace_fragment>
    }`,
  }));
  lights.onBeforeRender = dust.onBeforeRender;
  scene.add(lights);

  const wing = new BufferGeometry();
  wing.setAttribute('position', new Float32BufferAttribute([
    0, 0, 0, .12, .10, -.08, .16, .12, -.01, .14, .08, .045, .09, .05, .054,
    .098, .045, .095, .069, .02, .11, .022, .007, .08,
  ], 3));
  wing.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]);
  const colors = [0x715998, 0xc8fbdb, 0xc7ffd9, 0x69e1d0, 0x9969a4, 0xffca9a, 0xf8a889, 0x9171b2];
  wing.setAttribute('color', new Float32BufferAttribute(colors.flatMap(c => new Color(c).toArray()), 3));
  const pigment = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  pigment.transparent = true;
  pigment.depthWrite = false;
  pigment.forceSinglePass = true;
  pigment.onBeforeCompile = shader => {
    shader.vertexShader = 'varying float wingDepth;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nwingDepth = -mvPosition.z;');
    shader.fragmentShader = 'varying float wingDepth;\n' + shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.a *= smoothstep(.76, 1.45, wingDepth);');
  };
  const { perGrove, pace, flutterSpeed, flapSpeed } = WOOD.butterflies;
  const homes = [[-2.9,1.2,.6], [2.75,1.04,-.2], [-3,1.8,-3.8], [4.6,1.2,4.7]];
  for (const [x,z] of groveCentres()) {
    for (let i = 0; i < perGrove; i++) {
      homes.push([x + (random()-.5)*7, .65+random()*1.2, z + (random()-.5)*7]);
    }
  }
  const routes = homes.map(([x,,z], i) => createRoamer(createRandom(WOOD.seed+401+i),x,z));
  const { butterfliesPerStop, butterflyRadius } = WOOD.approach;
  for (const { x, z, step } of approachStops()) {
    for (let i = 0; i < butterfliesPerStop; i++) {
      homes.push([x, .95 + i % 3 * .24, z]);
      const pose = { x, z, yaw: 0 };
      routes.push(distance => {
        const angle = distance * .62 + step + i * 2.4;
        pose.x = x + Math.cos(angle) * butterflyRadius;
        pose.z = z + Math.sin(angle) * butterflyRadius;
        pose.yaw = -angle;
        return pose;
      });
    }
  }
  const wings = new InstancedMesh(wing, pigment, homes.length * 2);
  wings.name = 'Forest butterflies';
  wings.frustumCulled = false;
  scene.add(wings);
  const body = new Object3D(), joint = new Object3D();
  return (t, player) => {
    time.value = t;
    wings.count = 0;
    homes.forEach(([,y], i) => {
      const {x,z,yaw} = routes[i](t*pace);
      if (Math.hypot(x-player.x,z-player.z) > WOOD.wildlifeViewDistance) return;
      const a = t * flutterSpeed + i * 2;
      body.position.set(x + .64*Math.sin(a), y + .22*Math.sin(a*2.31), z + .52*Math.cos(a));
      body.rotation.set(.26*Math.sin(a), yaw, 0, 'YXZ');
      body.updateMatrix();
      const fold = .65 + .60*Math.sin(t*flapSpeed+i);
      for (const side of [-1,1]) {
        // Rotate the opposite wing around Y to mirror its span without a negative instance scale.
        joint.rotation.set(0, side < 0 ? Math.PI : 0, fold, 'YZX');
        joint.updateMatrix();
        wings.setMatrixAt(wings.count++, joint.matrix.premultiply(body.matrix));
      }
    });
    wings.instanceMatrix.needsUpdate = true;
  };
}

export function dressForest(scene) {
  const sky = daylight(scene);
  const time = { value: 0 };
  const shade = forestFloor(scene, time);
  const glints = [];
  const forest = plantForest(scene, glints, shade);
  growAncientTree(scene, forest);
  forest.finish();
  const animatePond = addPond(scene);
  addMist(scene, time);
  const animateLights = forestLights(scene, glints, time);
  const animateWildlife = addWildlife(scene);
  return (elapsed, playerPosition, eyePosition) => {
    sky.position.copy(playerPosition);
    animatePond(elapsed, playerPosition, eyePosition);
    animateLights(elapsed, playerPosition);
    animateWildlife(elapsed, playerPosition);
  };
}
