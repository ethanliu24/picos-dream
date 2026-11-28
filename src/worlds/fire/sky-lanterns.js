import {
  CylinderGeometry, DoubleSide, InstancedBufferAttribute, MeshBasicMaterial, PlaneGeometry, SphereGeometry,
} from 'three';
import { getGlowTexture } from '../../shared/helpers/assets.js';
import { createRandom } from '../../shared/helpers/random.js';
import { batches } from './lanterns.js';
import { walkBounds } from './terrain.js';
import { fireStyle } from './settings.js';

export function addSkyLanterns(scene) {
  const cfg = fireStyle.flight;
  const random = createRandom(fireStyle.seed + 1);
  const clock = { value: 0 };
  const paper = new CylinderGeometry(.46,.32,1,8);
  const flame = new SphereGeometry(1,10,6);
  const halo = new PlaneGeometry();
  const batch = batches(scene);
  const flights = [];

  function material(options) {
    const surface = new MeshBasicMaterial({ ...options, transparent: true, depthWrite: false });
    surface.onBeforeCompile = shader => {
      shader.uniforms.flightTime = clock;
      shader.uniforms.fadeFraction = { value: cfg.fadeFraction };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 flight;
        uniform float flightTime, fadeFraction;
        varying float visibility;`).replace('#include <begin_vertex>', `#include <begin_vertex>
        float offsetY;
        visibility = 1.0;
        if (flight.w > 0.5) {
          float cycle = fract(flight.z + flightTime * flight.y / flight.x);
          offsetY = cycle * flight.x;
          visibility = smoothstep(0.0, fadeFraction, min(cycle, 1.0 - cycle));
        } else {
          offsetY = flight.x * sin(flightTime * flight.y + flight.z);
        }
        transformed.y += offsetY / instanceMatrix[1].y;`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float visibility;')
        .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= visibility;');
    };
    return surface;
  }

  const skin = material({ color: cfg.paper });
  const wick = material({ color: cfg.flame });
  const glow = material({ color: cfg.halo, map: getGlowTexture(), opacity: cfg.haloOpacity, side: DoubleSide });
  function scatter({ count, launchHeight, hoverHeight, ceiling, size: sizeRange }, keepCourseClear) {
    const spanX = walkBounds.maxX - walkBounds.minX + 2 * cfg.mapPadding;
    const spanZ = walkBounds.maxZ - walkBounds.minZ + 2 * cfg.mapPadding;
    const columns = Math.max(1, Math.round(Math.sqrt(count * spanX / spanZ)));
    const rows = Math.ceil(count / columns);
    for (let i = 0; i < count; i++) {
      // Jitter each grid cell to spread the lanterns without visible rows.
      const x = walkBounds.minX - cfg.mapPadding + spanX * (i % columns + random()) / columns;
      const z = walkBounds.minZ - cfg.mapPadding + spanZ * (Math.floor(i / columns) + random()) / rows;
      if (keepCourseClear && Math.abs(x)<7 && z>-14 && z<7) continue;
      const angle = Math.atan2(z, x);
      const rising = random() < cfg.risingFraction;
      const y = random(...(rising ? launchHeight : hoverHeight));
      const size = random(...sizeRange);
      if (rising) flights.push(Math.max(.1,random(...ceiling)-y),random(...cfg.riseSpeed),random(),1);
      else flights.push(random(...cfg.hoverRange),random(...cfg.hoverSpeed),random(0,2*Math.PI),0);

      batch.add(paper,skin,x,y,z,size,size*1.27,size);
      batch.add(flame,wick,x,y-size*.46,z,size*.32,size*.16,size*.32);
      batch.add(halo,glow,x,y,z,size*4.9,size*4.9,1,0,Math.PI/2-angle);
    }
  }

  scatter({ ...cfg, count: fireStyle.scatter.skyLanterns }, true);
  scatter(cfg.upper, false);
  const motion = new InstancedBufferAttribute(new Float32Array(flights), 4);
  for (const geometry of [paper,flame,halo]) geometry.setAttribute('flight',motion);
  // The shader moves instances beyond their static bounding spheres.
  const start = scene.children.length;
  batch.finish();
  for (const mesh of scene.children.slice(start)) mesh.frustumCulled = false;
  return time => { clock.value = time; };
}
