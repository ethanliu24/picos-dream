import { Color, InstancedMesh, Object3D, PlaneGeometry, ShaderMaterial } from 'three';
import { createRandom } from '../../shared/helpers/random.js';
import { NOISE_GLSL } from '../../shared/helpers/shader.js';
import { WOOD, groveCentres } from './settings.js';

export function addMist(scene, time) {
  const cfg = WOOD.mist;
  const banks = [[-7,-9], [6,-13], [-12,3], [13,3], [0,16]];
  const random = createRandom(WOOD.seed + 81);
  for (const [x, z] of groveCentres()) {
    for (let i = 0; i < cfg.banksPerGrove; i++) {
      banks.push([x + random(-6,6), z + random(-6,6)]);
    }
  }
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time, opacity: { value: cfg.opacity }, speed: { value: cfg.speed } },
    vertexShader: `varying vec2 st; varying vec3 tint; varying float depth, phase;
      void main(){
        st = uv;
        tint = instanceColor;
        vec3 root = instanceMatrix[3].xyz;
        phase = dot(root.xz, vec2(.73,.28));
        vec4 mv = modelViewMatrix * vec4(root, 1.);
        mv.xy += position.xy * vec2(instanceMatrix[0].x, instanceMatrix[1].y);
        depth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: NOISE_GLSL + `
      uniform float time, opacity, speed;
      varying vec2 st; varying vec3 tint; varying float depth, phase;
      void main(){
        vec2 p = st * vec2(5.,2.) + vec2(phase-time*speed,0.);
        float cloud = .69*valueNoise(p) + .31*valueNoise(p*2.7+.8);
        float ridge = .43+.16*sin(st.x*6.+phase+time*speed)+.25*(cloud-.5);
        float edge = sin(3.14159*st.x)*sin(3.14159*st.y);
        float fade = smoothstep(2.,7.,depth)*(1.-smoothstep(20.,48.,depth));
        float alpha = exp(-19.*pow(abs(st.y-ridge),2.))*edge*smoothstep(.25,.76,cloud);
        gl_FragColor = vec4(tint, alpha*opacity*fade);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new InstancedMesh(new PlaneGeometry(), material, banks.length);
  const pose = new Object3D();
  banks.forEach(([x,z], i) => {
    pose.position.set(x, random(.85,1.65), z);
    pose.scale.set(cfg.width*random(.8,1.2), cfg.height, 1);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
    mesh.setColorAt(i, new Color(cfg.colors[i % cfg.colors.length]));
  });
  mesh.name = 'Drifting forest mist';
  scene.add(mesh);
}
