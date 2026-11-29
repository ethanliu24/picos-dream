import { createRoamer } from './roaming.js';
import {
  Color, ConeGeometry, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh,
  MeshStandardMaterial, Object3D, SphereGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRandom } from '../../shared/helpers/random.js';
import { WOOD, groveCentres } from './settings.js';
import { TAU } from './forms.js';

// Body half-extents, shoulder height, head centre and hind/fore limb proportions.
const forms = {
  deer:      { body: [.22,.31,.65], y: .91, head: [1.53,.58], face: [.15,.17,.25], leg: .060 },
  fox:       { body: [.17,.19,.43], y: .43, head: [.64,.41], face: [.16,.15,.19], leg: .048 },
  capybara:  { body: [.29,.31,.54], y: .43, head: [.60,.42], face: [.21,.22,.28], leg: .085 },
  orangutan: { body: [.32,.43,.30], y: .66, head: [1.05,.20], face: [.22,.22,.19], leg: .11 },
  raccoon:   { body: [.22,.24,.39], y: .37, head: [.53,.35], face: [.18,.15,.18], leg: .055 },
};

function mammalGeometry(kind, coat) {
  const parts = [];
  const shape = forms[kind];
  const [w,h,d] = shape.body, [headY,headZ] = shape.head, [fw,fh,fd] = shape.face;
  const dark = 0x463934, cream = 0xf0d6af;
  function part(x,y,z, sx,sy,sz, color, tilt=0, lean=0, leg=0, cone=false) {
    const g = cone ? new ConeGeometry(1,2,7) : new SphereGeometry(1,8,5);
    g.scale(sx,sy,sz).rotateX(tilt).rotateZ(lean).translate(x,y,z);
    const tint = new Color(color), colors = [], gait = [];
    for (let i=0; i<g.attributes.position.count; i++) {
      colors.push(tint.r,tint.g,tint.b);
      gait.push(leg*Math.max(0, 1-g.attributes.position.getY(i)/shape.y));
    }
    g.setAttribute('color', new Float32BufferAttribute(colors,3));
    g.setAttribute('gait', new Float32BufferAttribute(gait,1));
    parts.push(g);
  }
  part(0,shape.y,0,w,h,d,coat);
  if (kind === 'deer') part(0,1.25,.42,.13,.37,.16,coat,.40);
  part(0,headY,headZ,fw,fh,fd,coat);
  const muzzle = kind === 'fox' ? .19 : fd*.55;
  part(0,headY-.046,headZ+fd*.76,fw*.70,fh*.63,muzzle,kind === 'orangutan' ? dark : cream);
  part(0,headY-.02,headZ+fd*.76+muzzle*.88,fw*.32,.029,.032,dark);
  for (const side of [-1,1]) {
    if (kind === 'raccoon') part(side*fw*.53,headY+.025,headZ+fd*.77,.09,.05,.04,dark,0,side*.3);
    part(side*fw*.65,headY+.036,headZ+fd*.83,.024,.025,.025,0x211f24);
    const pointed = kind === 'fox' || kind === 'deer';
    part(side*fw*.67,headY+fh*.87,headZ-.026,.066,pointed ? .14 : .061,.046,coat,0,-side*.28,0,pointed);
    for (const end of [-1,1]) {
      const arm = kind === 'orangutan' && end === 1;
      const x = side*w*(arm ? 1.05 : .66);
      const z = end*d*.58 + (arm ? .11 : 0);
      const top = shape.y*(arm ? 1.32 : .89);
      part(x,top*.50,z,shape.leg,top*.51,shape.leg*1.2,coat,0,0,side*end);
      part(x,.055,z+.035,shape.leg,.055,shape.leg*1.5,dark,0,0,side*end);
    }
    if (kind === 'deer') {
      part(side*.15,1.86,.53,.028,.24,.030,cream,-.3,-side*.36);
      part(side*.22,1.91,.59,.019,.12,.021,cream,.48,-side*.44);
      for (let j=0; j<3; j++) part(side*w*.90,1.00,-.27+j*.17,.025,.035,.037,cream);
    }
    if (kind === 'orangutan') part(side*.17,headY-.065,headZ+.10,.11,.15,.065,0x774234);
  }
  if (kind === 'fox') {
    part(0,.41,-.60,.14,.15,.34,coat,-.26);
    part(0,.35,-.88,.105,.10,.15,cream,-.26);
  }
  if (kind === 'raccoon') {
    for (let j=0; j<6; j++) {
      const radius = .095-.006*j;
      part(0,.34+j*.022,-.32-j*.08,radius,radius,.091,j%2 ? dark : coat);
    }
  }
  const result = mergeGeometries(parts);
  parts.forEach(g => g.dispose());
  return result;
}

export function addMammals(scene) {
  const centres = groveCentres();
  const populations = Object.entries(WOOD.mammals).map(([kind,cfg], species) => {
    const random = createRandom(WOOD.seed + 317 + species);
    const actors = [];
    centres.forEach(([x,z], index) => {
      if (index % cfg.every !== cfg.offset) return;
      for (let i=0; i<cfg.group; i++) {
        actors.push({ roam: createRoamer(random,x+random(-1,1),z+random(-1,1), true),
          scale: cfg.size*random(.82,1.12), speedScale: random(.83,1.15), phase: random(0,TAU) });
      }
    });
    const material = new MeshStandardMaterial({vertexColors:true, roughness:.92});
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute float gait, stepPhase;\n' + shader.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
         transformed.z += .14*gait*sin(stepPhase);
         transformed.y += .06*max(0.,gait*cos(stepPhase));`);
    };
    const geometry = mammalGeometry(kind,cfg.coat);
    const phases = new InstancedBufferAttribute(new Float32Array(actors.length),1);
    geometry.setAttribute('stepPhase',phases);
    const mesh = new InstancedMesh(geometry,material,actors.length);
    mesh.name = kind;
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    return { mesh, phases, actors, cfg };
  });
  const pose = new Object3D();
  return (time,player) => {
    for (const { mesh, phases, actors, cfg } of populations) {
      mesh.count = 0;
      for (const a of actors) {
        const route = a.roam(time*cfg.pace*a.speedScale);
        if (Math.hypot(route.x-player.x,route.z-player.z) > WOOD.wildlifeViewDistance) continue;
        const step = a.phase + time*cfg.stride*a.speedScale;
        pose.position.set(route.x, .025*Math.abs(Math.sin(step)), route.z);
        pose.rotation.y = route.yaw;
        pose.scale.setScalar(a.scale);
        pose.updateMatrix();
        phases.setX(mesh.count,step);
        mesh.setMatrixAt(mesh.count++,pose.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      phases.needsUpdate = true;
    }
  };
}
