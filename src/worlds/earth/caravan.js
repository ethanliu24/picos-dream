import { Color, Float32BufferAttribute, InstancedMesh, MeshStandardMaterial, Object3D, SphereGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRandom } from '../../shared/helpers/random.js';
import { EARTH } from './settings.js';
import { heightAt } from './terrain.js';

// Rounded forms in profile, merged once and shared by the whole pack.
function camelGeometry() {
  const body = [], neck = [];
  let parts = body;
  function oval(x,y,z,w,h,d,angle=0,tint=0xc79160) {
    const shape = new SphereGeometry(1,12,8);
    shape.scale(w,h,d).rotateX(angle).translate(x,y,z);
    const color = new Color(tint);
    const colors = [];
    for (let i=0; i<shape.attributes.position.count; i++) colors.push(color.r,color.g,color.b);
    shape.setAttribute('color',new Float32BufferAttribute(colors,3));
    parts.push(shape);
  }
  oval(0,1.15,0,.33,.44,.77);
  oval(0,1.50,-.12,.27,.41,.39);
  parts = neck;
  oval(0,1.57,.64,.18,.60,.23,.42);
  oval(0,2.06,.92,.17,.18,.29);
  oval(0,2.02,1.14,.14,.11,.17,0,0xae7852);
  parts = body;
  oval(0,1.01,-.73,.055,.34,.06,-.18);
  for (const side of [-1,1]) {
    parts = neck;
    oval(side*.12,2.20,.82,.055,.09,.05);
    oval(side*.15,2.10,.99,.025,.026,.025,0,0x463028);
    parts = body;
    oval(side*.29,1.15,-.08,.12,.25,.32,0,0x98614e);
  }
  const leg = [];
  parts = leg;
  oval(0,-.48,0,.083,.54,.10);
  oval(0,-.93,.025,.10,.072,.13,0,0x836049);
  const geometry = { body: mergeGeometries(body), neck: mergeGeometries(neck).translate(0,-1.2,-.46), leg: mergeGeometries(leg) };
  for (const part of [...body,...neck,...leg]) part.dispose();
  return geometry;
}

export function addCaravan(scene, reserve) {
  const c = EARTH.caravan;
  const count = c.packs.reduce((total,pack) => total + pack[2], 0);
  if (!count) return () => {};
  const random = createRandom(EARTH.seed + 4);
  const geometry = camelGeometry();
  const material = new MeshStandardMaterial({vertexColors:true,roughness:.95});
  const pack = new InstancedMesh(geometry.body,material,count);
  const heads = new InstancedMesh(geometry.neck,material,count);
  const animals = [];
  pack.name = 'Pack camels';
  const pose = new Object3D();
  const legs = new InstancedMesh(geometry.leg,material,count*4);
  for (const [u,v,size,heading] of c.packs) {
    if (!size) continue;
    const cx = u*EARTH.terrain.radius, cz = v*EARTH.terrain.radius;
    reserve(cx,cz,c.routeRadius+2,false);
    for (let i=0; i<size; i++) {
      const scale = random(...c.scale);
      animals.push({cx,cz,scale,angle:heading+i*2*Math.PI/size, phase:random(0,Math.PI*2),
        pace:random(.8,1.2), footprint:reserve(cx,cz,.78*scale)});
    }
  }
  scene.add(pack,heads,legs);
  for (const mesh of [pack,heads,legs]) mesh.frustumCulled = false;
  const joint = new Object3D();
  function animate(time) {
    for (let i=0; i<animals.length; i++) {
      const {cx,cz,scale,angle,phase,pace,footprint} = animals[i];
      const theta = angle + time*c.walkSpeed/c.routeRadius;
      const x = cx+c.routeRadius*Math.cos(theta), z = cz+c.routeRadius*Math.sin(theta);
      footprint.x = x;
      footprint.z = z;
      const stride = time*c.walkSpeed*c.strideRate + phase;
      pose.position.set(x,heightAt(x,z)+.024*Math.cos(2*stride),z);
      pose.rotation.y = -theta;
      pose.scale.setScalar(scale);
      pose.updateMatrix();
      pack.setMatrixAt(i,pose.matrix);
      for (let k=0; k<4; k++) {
        const side = k<2 ? -1 : 1, end = k%2 ? -1 : 1;
        joint.position.set(side*.21,1,end*.45+side*.07);
        joint.rotation.set(side*end*c.strideAngle*Math.sin(stride),0,0);
        joint.updateMatrix();
        legs.setMatrixAt(i*4+k,joint.matrix.premultiply(pose.matrix));
      }
      joint.position.set(0,1.2,.46);
      const t = time*c.idleSpeed*pace + phase;
      joint.rotation.set(c.headDip * (.5+.5*Math.sin(t))**3, c.headTurn*Math.sin(.67*t+phase), 0);
      joint.updateMatrix();
      heads.setMatrixAt(i,joint.matrix.premultiply(pose.matrix));
    }
    pack.instanceMatrix.needsUpdate = true;
    legs.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
  }
  animate(0);
  return animate;
}
