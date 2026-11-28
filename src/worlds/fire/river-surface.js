import { Color, ShaderMaterial, UniformsLib, UniformsUtils, Vector3 } from 'three';
import { NOISE_GLSL } from '../../shared/helpers/shader.js';
import { fireStyle } from './settings.js';

const cfg = fireStyle.river;
// Cross-current and downstream wave directions, with their relative amplitudes.
const waves = [new Vector3(.72,1,.65), new Vector3(-1.1,1.7,.35)];

export function waveHeight(x,z,u,time) {
  const downstream = z + time * cfg.currentSpeed;
  let swell = 0;
  for (const wave of waves) {
    swell += wave.z * Math.sin((x*wave.x + downstream*wave.y) * cfg.waveScale);
  }
  return swell * cfg.waveHeight * (1-u*u);
}

export function createRiverMaterial(boats, near) {
  const { sky, lighting } = fireStyle;
  return new ShaderMaterial({
    fog: true, transparent: true,
    defines: { BOAT_COUNT: boats.lamps.length },
    uniforms: {
      ...UniformsUtils.clone(UniformsLib.fog),
      time: { value: 0 }, currentSpeed: { value: cfg.currentSpeed }, waves: { value: waves },
      waveScale: { value: cfg.waveScale }, waveHeight: { value: cfg.waveHeight },
      rippleStrength: { value: cfg.rippleStrength }, skyReflection: { value: cfg.skyReflection },
      low: { value: new Color(cfg.low) }, high: { value: new Color(cfg.high) },
      horizon: { value: new Color(sky.find(([stop]) => stop >= .5)[1]) }, zenith: { value: new Color(sky[0][1]) },
      keyDirection: { value: new Vector3(...lighting.direction).normalize() },
      keyColor: { value: new Color(lighting.key) }, foam: { value: cfg.foam },
      bankOpacity: { value: cfg.bankOpacity }, lamps: { value: boats.lamps },
      reflectionTint: { value: new Color(cfg.reflection) }, glint: { value: cfg.glint },
      nearZ: { value: near }, spacing: { value: boats.spacing }, travel: boats.travel,
    },
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec3 world;
      varying float across;
      uniform vec3 waves[2];
      uniform float time, currentSpeed, waveScale, waveHeight;
      void main() {
        across = uv.x;
        world = (modelMatrix * vec4(position,1.)).xyz;
        vec2 p = vec2(world.x,world.z + time*currentSpeed) * waveScale;
        float swell = 0.;
        for (int i = 0; i < 2; i++) swell += waves[i].z * sin(dot(waves[i].xy,p));
        world.y += swell * waveHeight * (1.-across*across);
        vec4 mvPosition = viewMatrix * vec4(world,1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      ${NOISE_GLSL}
      varying vec3 world;
      varying float across;
      uniform vec3 low, high, horizon, zenith, keyDirection, keyColor, reflectionTint;
      uniform vec3 lamps[BOAT_COUNT];
      uniform float time, currentSpeed, rippleStrength, skyReflection, foam, bankOpacity;
      uniform float nearZ, spacing, travel, glint;

      void main() {
        vec2 p = world.xz + vec2(0.,time*currentSpeed);
        float noise = valueNoise(p*1.7);
        float ripple = sin(dot(p,vec2(3.8,6.1)) + noise*4.)
          + .5*sin(dot(p,vec2(-5.3,9.2)) - time*.4);
        vec3 view = normalize(cameraPosition-world);
        vec3 n = normalize(cross(dFdx(world),dFdy(world)));
        n.xz += rippleStrength * vec2(ripple,cos(p.y*8. + noise*3.));
        n = normalize(n);
        vec3 reflected = reflect(-view,n);
        float fresnel = .035 + .965*pow(1.-clamp(dot(n,view),0.,1.),5.);
        float bank = smoothstep(.55,1.,abs(across));
        vec3 body = mix(low,high,clamp(.1 + .78*bank + .12*noise,0.,1.));
        vec3 sky = mix(horizon,zenith,sqrt(max(reflected.y,0.)));
        vec3 color = mix(body,sky,clamp(skyReflection*(.12 + .88*fresnel),0.,1.));
        color += keyColor * pow(max(dot(reflected,keyDirection),0.),110.) * .45;
        float lace = smoothstep(.86,1.,abs(across) + .06*(noise-.5)) * smoothstep(.3,.8,noise);
        color = mix(color,high + vec3(.15),lace*foam);

        // Boats are evenly spaced along Z. Only nearby candles contribute to this stretch.
        float closest = floor((nearZ-world.z-travel)/spacing + .5);
        for (int j = 0; j < min(3,BOAT_COUNT); j++) {
          int index = int(mod(closest + float(j) - floor(float(min(3,BOAT_COUNT))/2.),float(BOAT_COUNT)));
          vec3 lamp = lamps[index];
          vec2 offset = world.xz - lamp.xy;
          offset.x += n.x*.52;
          float pool = exp(-dot(offset,offset)*5.);
          float streak = exp(-abs(offset.x)*7. - abs(offset.y)*2.);
          color += reflectionTint * glint * lamp.z * (.26*pool + streak*(.35 + .65*smoothstep(-.65,.9,ripple)));
        }
        gl_FragColor = vec4(color,mix(1.,max(bankOpacity,fresnel),bank));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
