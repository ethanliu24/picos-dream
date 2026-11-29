import { createTeal } from './teal.js';
import { heightAt, PLACES } from './terrain.js';
import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, Float32BufferAttribute,
  Group, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry,
  ShaderMaterial, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3,
} from 'three';
import { WATER } from './settings.js';

export const LOCKDOWN_HALF_WIDTH = 1.85;

export function buildShore(scene) {
  const blue = new MeshStandardMaterial({ color: WATER.shore.palette.blue });
  const brass = new MeshStandardMaterial({ color: WATER.shore.palette.brass, metalness: 0.28, roughness: 0.38 });
  const red = new MeshStandardMaterial({ color: WATER.shore.palette.red });
  const ivory = new MeshStandardMaterial({ color: WATER.shore.palette.ivory });
  const dark = new MeshStandardMaterial({ color: WATER.shore.palette.dark });
  const peach = new MeshStandardMaterial({ color: WATER.shore.palette.peach });
  const sphere = new SphereGeometry(1, 24, 16);
  const box = new BoxGeometry();
  const pipe = new CylinderGeometry(1, 1, 1, 12);

  function prop(parent, geometry, material, position, scale) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function group([x, z]) {
    const root = new Group();
    root.position.set(x, heightAt(x, z), z);
    scene.add(root);
    return root;
  }

  const faucet = group(PLACES.faucet);
  const spoutZ = 0.52;
  const faucetOutlet = new Vector3(0, 0.821, spoutZ).add(faucet.position);
  prop(faucet, pipe, blue, [0, 0.5, 0], [0.09, 1, 0.09]);
  prop(faucet, box, brass, [0, 1, spoutZ / 2], [0.17, 0.16, spoutZ + 0.04]);
  prop(faucet, pipe, brass, [0, 0.92, spoutZ], [0.08, 0.19, 0.08]);
  prop(faucet, box, brass, [0, 1.17, 0.04], [0.32, 0.045, 0.055]);
  prop(faucet, pipe, brass, [0, 1.1, 0.04], [0.035, 0.15, 0.035]);

  prop(faucet,pipe,ivory,[0,.055,0],[.33,.11,.33]);
  for (const h of [.17,.62,.87]) prop(faucet,pipe,brass,[0,h,0],[.117,.055,.117]);
  for (const x of [-.17,.17]) prop(faucet,sphere,brass,[x,1.17,.04],[.047,.04,.04]);
  prop(faucet,pipe,dark,[0,.83,spoutZ],[.054,.018,.054]);

  const station = group(PLACES.station);
  for (const x of [-0.52, 0.52]) {
    for (const z of [-0.38, 0.38]) prop(station, box, red, [x, 0.65, z], [0.09, 1.3, 0.09]);
  }
  prop(station, box, ivory, [0, 1.24, 0], [1.3, 0.13, 1]);
  prop(station, box, red, [0, 1.57, -0.42], [1.3, 0.56, 0.1]);
  prop(station, sphere, peach, [-0.68, 1.28, 0.18], [0.22, 0.16, 0.12]);
  for (const x of [-.34, .34]) {
    prop(station, box, ivory, [x,.57,.57],[.053,1.25,.064]).rotation.x=-.25;
  }
  for (let rung=0;rung<4;rung++) {
    prop(station, box, red,[0,.19+rung*.25,.67-rung*.065],[.69,.055,.075]);
  }
  const buoy = new Group();
  buoy.position.set(.63,1.04,.36);
  station.add(buoy);
  for(let arc=0;arc<8;arc++) {
    prop(buoy,new TorusGeometry(.24,.065,10,9,Math.PI/4),arc%2 ? ivory : red,
      [0,0,0],[1,1,1]).rotation.z=arc*Math.PI/4;
  }
  const teal = createTeal();
  station.add(teal.root);

  const clam = group(PLACES.clam);
  const lid = new Group();
  clam.add(lid);
  lid.position.set(0, 0.29, -0.35);
  const valve = new SphereGeometry(1,72,28);
  const verts = valve.attributes.position;
  const nacre = [];
  for(let i=0;i<verts.count;i++){
    const x=verts.getX(i),y=verts.getY(i),z=verts.getZ(i);
    const angle=Math.atan2(x,z+1.05), ridge=.5+.5*Math.cos(42*angle);
    verts.setXYZ(i,x*(.84+.16*z)*(1+.045*ridge),y*(.67+.33*ridge),z+.045*ridge);
    const c=new Color(0xcd78ad).lerp(new Color(0xffe3c9),ridge*.48+.28*(1-Math.abs(y)));
    nacre.push(c.r,c.g,c.b);
  }
  valve.setAttribute('color',new Float32BufferAttribute(nacre,3));
  valve.computeVertexNormals();
  const motherOfPearl=new MeshStandardMaterial({vertexColors:true,metalness:.21,roughness:.25});
  prop(clam,valve,motherOfPearl,[0,.17,.04],[.92,.19,.56]);
  prop(lid,valve,motherOfPearl,[0,.045,.38],[.94,.18,.55]);
  for (const x of [-0.18, 0.18]) prop(lid, sphere, dark, [x, 0.015, 0.78], [0.075, 0.015, 0.025]);

  const { waitSeconds, yawnSeconds } = WATER.shore.clam;
  let wakeAngle = 0;

  const barrier = group([PLACES.exit[0], PLACES.exit[1] - 1.15]);
  for (const x of [-LOCKDOWN_HALF_WIDTH, LOCKDOWN_HALF_WIDTH]) prop(barrier, pipe, ivory, [x, 0.65, 0], [0.09, 1.3, 0.09]);
  for(const x of [-LOCKDOWN_HALF_WIDTH, LOCKDOWN_HALF_WIDTH]){
    prop(barrier,sphere,brass,[x,1.32,0],[.095,.083,.095]);
    for(const h of [.12,.96,1.11])prop(barrier,pipe,red,[x,h,0],[.094,.042,.094]);
  }
  const rope = prop(barrier, new TorusGeometry(LOCKDOWN_HALF_WIDTH, 0.028, 6, 32, Math.PI), red,
    [0, 1.14, 0], [1, 0.13, 1]);
  rope.rotation.z = Math.PI;
  const board = document.createElement('canvas');
  board.width = 256;
  board.height = 64;
  const pen = board.getContext('2d');
  pen.fillStyle = '#fff0d4';
  pen.fillRect(0, 0, 256, 64);
  pen.fillStyle = '#982e28';
  pen.font = 'bold 28px sans-serif';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillText('BEACH CLOSED', 128, 32);
  const sign = new CanvasTexture(board);
  sign.colorSpace = SRGBColorSpace;
  const signFace = new PlaneGeometry(1.3, 0.325);
  const signMaterial = new MeshBasicMaterial({ map: sign });
  for (const side of [-1, 1]) {
    const face = prop(barrier, signFace, signMaterial, [0.33, 1.02, side * 0.034], [1, 1, 1]);
    face.castShadow = false;
    face.rotation.y = side < 0 ? Math.PI : 0;
  }

  const bubble = new Mesh(sphere, new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { tint: { value: new Color(0xa8fcff) } },
    vertexShader: `
      varying vec3 eye;
      varying vec3 facing;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        eye = -p.xyz;
        facing = normalMatrix * normal;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform vec3 tint;
      varying vec3 eye;
      varying vec3 facing;
      void main() {
        float rim = pow(1.0 - max(dot(normalize(facing), normalize(eye)), 0.0), 3.0);
        vec3 n=normalize(facing);
        vec3 pearl=.7+.3*cos(vec3(0.,2.,4.)+n.y*6.+n.x*2.);
        float glint=pow(max(dot(n,normalize(vec3(-.4,.7,.5))),0.),92.);
        gl_FragColor = vec4(mix(tint,pearl,rim)+glint, 0.022 + 0.57 * rim + .32*glint);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  bubble.visible = false;
  scene.add(bubble);
  const mouth = clam.position.clone().add(new Vector3(0, 0.45, 0.5));
  const bubbleCenter = new Vector3();

  return {
    faucet: faucet.position,
    faucetOutlet,
    station: station.position,
    teal,
    clam: clam.position,
    barrier,
    startClamWake() {
      wakeAngle = lid.rotation.x;
    },
    animate(elapsed, position, bubbleTime, announcing, clamIdleTime) {
      teal.animate(elapsed, announcing);
      if (bubbleTime > 0 && bubbleTime < 1) {
        const openAngle = -0.66 * Math.sin(Math.PI * bubbleTime);
        lid.rotation.x = MathUtils.lerp(wakeAngle, openAngle, MathUtils.smoothstep(bubbleTime, 0, 0.3));
      } else {
        const cycle = clamIdleTime % (waitSeconds + yawnSeconds);
        const yawn = MathUtils.clamp((cycle - waitSeconds) / yawnSeconds, 0, 1);
        lid.rotation.x = -0.48 * Math.sin(Math.PI * yawn) ** 2;
      }
      bubble.visible = bubbleTime > 0.2;
      if (bubble.visible) {
        const expansion = MathUtils.smoothstep(bubbleTime, 0.2, 0.86);
        bubbleCenter.copy(position);
        bubbleCenter.y += 0.67;
        bubble.position.lerpVectors(mouth, bubbleCenter, expansion);
        bubble.scale.setScalar(MathUtils.lerp(0.08, 0.87, expansion));
      }
    },
  };
}
