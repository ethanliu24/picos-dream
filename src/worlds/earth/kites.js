import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import { createRandom } from '../../shared/helpers/random.js';
import { EARTH } from './settings.js';
import { heightAt } from './terrain.js';

// A swept, slightly cupped wing, mirrored at the shoulder for the opposite side.
function wingGeometry() {
  const wing = new BufferGeometry();
  wing.setAttribute('position',new Float32BufferAttribute([
    0,0,.12, .52,.08,.14, 1,.02,-.24, .60,.03,-.18, .18,-.02,-.19, 0,0,-.12,
  ],3));
  wing.setIndex([0,1,4, 1,2,3, 1,3,4, 0,4,5]);
  wing.computeVertexNormals();
  return wing;
}

export function addKites(scene) {
  const cfg = EARTH.kites;
  if (!cfg.perThermal || !cfg.thermals.length) return () => {};
  const random = createRandom(EARTH.seed+19);
  const body = new SphereGeometry(1,10,8).scale(.10,.095,.35);
  const wing = wingGeometry();
  const feather = new MeshStandardMaterial({color:0x654235,roughness:.94,side:DoubleSide});
  const birds = [];
  for (const [u,v] of cfg.thermals) {
    const x = u*EARTH.terrain.radius, z = v*EARTH.terrain.radius;
    for (let i=0; i<cfg.perThermal; i++) {
      const root = new Group();
      const left = new Mesh(wing,feather), right = new Mesh(wing,feather);
      left.scale.x = -1;
      root.add(new Mesh(body,feather),left,right);
      root.scale.setScalar(random(...cfg.wingspan)*.5);
      root.rotation.order = 'YXZ';
      scene.add(root);
      birds.push({root,left,right,x,z,y:heightAt(x,z)+random(...cfg.altitude),
        radius:random(...cfg.orbit),speed:random(...cfg.turnSpeed),phase:random(0,2*Math.PI)});
    }
  }
  function animate(time) {
    for (const bird of birds) {
      const { root,left,right,radius,phase } = bird;
      const angle = phase + time*bird.speed;
      root.position.set(bird.x+radius*Math.cos(angle), bird.y+.7*Math.sin(2*angle), bird.z+radius*Math.sin(angle));
      root.rotation.y = -angle;
      root.rotation.z = .18+.09*Math.sin(angle);
      // A short burst of wingbeats between long glides on the thermal.
      const beats = Math.max(0,Math.sin(time*.8+phase));
      const lift = .12 + cfg.flapAngle*beats*beats*Math.sin(time*cfg.flapSpeed+phase);
      left.rotation.z = -lift;
      right.rotation.z = lift;
    }
  }
  animate(0);
  return animate;
}
