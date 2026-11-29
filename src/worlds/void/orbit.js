import {
  ExtrudeGeometry, Group, IcosahedronGeometry, InstancedMesh, LatheGeometry, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Object3D, Shape, Vector2,
} from 'three';
import { valueNoise } from '../../shared/helpers/random.js';
import { VOID } from './settings.js';

function ship() {
  const craft = new Group();
  const hull = new MeshStandardMaterial({ color: '#736b81', metalness: 0.4, roughness: 0.55, flatShading: true });
  const ports = new MeshBasicMaterial({ color: '#b8f1ff' });
  ports.color.multiplyScalar(2.2);
  // Profiles run from exhaust to nose along the flight axis.
  function spindle(profile, material, x, y, z) {
    const geo = new LatheGeometry(profile.map(([radius, along]) => new Vector2(radius, along)), 8);
    const mesh = new Mesh(geo.rotateZ(-Math.PI / 2), material);
    mesh.position.set(x,y,z);
    craft.add(mesh);
  }
  spindle([[0,-1.55],[0.29,-1.45],[0.38,-0.55],[0.22,1.15],[0,2.15]], hull, 0,0,0);
  const wing = new Shape();
  wing.moveTo(0.65,0);
  wing.lineTo(-1.5,1.5);
  wing.lineTo(-1.95,1.48);
  wing.lineTo(-1.25,0);
  wing.lineTo(-1.95,-1.48);
  wing.lineTo(-1.5,-1.5);
  wing.closePath();
  craft.add(new Mesh(new ExtrudeGeometry(wing, {
    depth: 0.09, bevelEnabled: true, bevelSize: 0.045, bevelThickness: 0.045, bevelSegments: 1,
  }).rotateX(Math.PI/2), hull));
  for (const side of [-1,1]) {
    spindle([[0,-0.72],[0.16,-0.67],[0.19,0.18],[0,0.86]], hull, -1.2,0,side*1.31);
    spindle([[0,-0.91],[0.11,-0.71],[0,-0.69]], ports, -1.2,0,side*1.31);
  }
  spindle([[0,-0.56],[0.22,-0.22],[0.12,0.38],[0,0.62]],
    new MeshStandardMaterial({ color: '#687f93', metalness: 0.6, roughness: 0.26 }), 0.35,0.22,0);
  return craft;
}

export function addOrbitalScenery(scene) {
  const craft = ship();
  const { shipScale, debrisScale, driftSpeed } = VOID.orbit;
  craft.scale.setScalar(shipScale);
  // Three silhouettes cross different parts of the sky from the arrival view.
  const rocks = [[-12,7,-31,0.82], [4,10,-44,1.15], [-25,1,-36,0.54]];
  const geometry = new IcosahedronGeometry(1,1);
  const points = geometry.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
    const radius = 0.67 + 0.56 * valueNoise(3*x+z, 4*y-z);
    points.setXYZ(i,x*radius, y*radius, z*radius);
  }
  geometry.computeVertexNormals();
  const debris = new InstancedMesh(geometry, new MeshStandardMaterial({
    color: '#65596d', roughness: 0.94, flatShading: true,
  }), rocks.length);
  scene.add(craft, debris);
  const rock = new Object3D();
  function animate(time) {
    const t = time * driftSpeed;
    craft.position.set(1.5 + 6*Math.sin(t*0.18), 4.6 + 1.4*Math.sin(t*0.29), -38 + 2*Math.cos(t*0.18));
    craft.rotation.set(0.65 + 0.12*Math.sin(t*0.33), -0.4, 0.23 + 0.07*Math.cos(t*0.29));
    rocks.forEach(([x,y,z,size], i) => {
      rock.position.set(x+Math.sin(t*0.23+i)*0.65, y+Math.cos(t*0.18+i)*0.4, z);
      rock.rotation.set(t*0.21+i*2.4, t*0.35+i, i*0.8);
      rock.scale.set(1.4,0.78,1).multiplyScalar(size*debrisScale);
      rock.updateMatrix();
      debris.setMatrixAt(i, rock.matrix);
    });
    debris.instanceMatrix.needsUpdate = true;
  }
  animate(0);
  debris.computeBoundingSphere();
  debris.boundingSphere.radius += 2;
  return animate;
}
