import { InstancedMesh, LatheGeometry, Object3D, Vector2 } from 'three';
import { createRandom } from '../../shared/helpers/random.js';
import { heightAt } from './terrain.js';
import { EARTH } from './settings.js';

export function createSites() {
  const footprints = [];
  function reserve(x,z,radius, solid = true) {
    const footprint = {x,z,radius,solid};
    footprints.push(footprint);
    return footprint;
  }
  function free(x,z,radius) {
    return Math.hypot(x,z) > EARTH.terrain.clearing + radius &&
      footprints.every(p => Math.hypot(x-p.x,z-p.z) > radius+p.radius);
  }
  function constrainMovement(position,previousX,previousZ) {
    for (const p of footprints) {
      if (!p.solid) continue;
      const dx = position.x-p.x, dz = position.z-p.z;
      const distance = Math.hypot(dx,dz);
      if (distance >= p.radius || distance === 0) continue;
      const x = p.x + dx*p.radius/distance, z = p.z + dz*p.radius/distance;
      if (Math.max(Math.abs(x),Math.abs(z)) > EARTH.terrain.radius) {
        position.x = previousX;
        position.z = previousZ;
        return;
      }
      position.x = x;
      position.z = z;
    }
  }
  return {reserve,free,constrainMovement};
}

export function addFormations(scene, sites, mesa, arch, rock, place) {
  const cfg = EARTH.rocks, radius = EARTH.terrain.radius;
  const random = createRandom(EARTH.seed);
  for (const [u,v,span,height,yaw] of cfg.arches) {
    const x=u*radius, z=v*radius;
    place(arch,rock,x,heightAt(x,z)-.48,z,span,height,span*.68).rotation.y=yaw;
    for (const side of [-1,1]) {
      sites.reserve(x+side*Math.cos(yaw)*span,z-side*Math.sin(yaw)*span,span*.24);
    }
  }
  const cap = new LatheGeometry([[0,0],[.85,0],[.60,.14],[.32,.40],[.28,.67],
    [.46,.73],[.95,.80],[1,.91],[.78,.98],[.18,1],[0,1]].map(([x,y])=>new Vector2(x,y)),20);
  const pose = new Object3D();
  for (const [geometry,count,isHoodoo] of [[mesa,cfg.mesas,false],[cap,cfg.hoodoos,true]]) {
    const batch = new InstancedMesh(geometry,rock,count);
    batch.count = 0;
    for (let i=0; i<count*16 && batch.count<count; i++) {
      const x=random(-radius,radius), z=random(-radius,radius);
      const width=random(...cfg.widths)*(isHoodoo ? .52 : 1);
      const depth=width*random(.66,1);
      if (!sites.free(x,z,width+1.2)) continue;
      pose.position.set(x,heightAt(x,z)-width*.22,z);
      pose.rotation.set(0,random(0,Math.PI*2),isHoodoo?random(-.1,.1):0);
      pose.scale.set(width,random(...cfg.heights),depth);
      pose.updateMatrix();
      batch.setMatrixAt(batch.count++,pose.matrix);
      sites.reserve(x,z,width*(isHoodoo ? .76 : .98));
    }
    scene.add(batch);
  }
  for (let i=0;i<cfg.skyline;i++) {
    const a=(i+random(-.3,.3))*2*Math.PI/cfg.skyline;
    const edge=radius/Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a)));
    const r=edge+random(8,18), x=r*Math.cos(a), z=r*Math.sin(a);
    place(mesa,rock,x,heightAt(x,z)-2,z,random(6,11),random(7,16),random(5,9)).rotation.y=a;
  }
}
