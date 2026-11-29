import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments, Vector3 } from 'three';
import { createRandom } from '../../shared/helpers/random.js';
import { EARTH } from './settings.js';
import { heightAt } from './terrain.js';

export function addTumbleweed(scene, audio) {
  const cfg = EARTH.tumbleweed;
  const random = createRandom(EARTH.seed + 81);
  const twigs = [];
  function segment(a,b) { twigs.push(a.x,a.y,a.z,b.x,b.y,b.z); }
  for (let i=0; i<48; i++) {
    const tip = new Vector3().setFromSphericalCoords(random(.72,1),Math.acos(random(-1,1)),random(0,2*Math.PI));
    const bend = tip.clone().multiplyScalar(.57);
    bend.x += random(-.22,.22);
    segment(new Vector3(),bend);
    segment(bend,tip);
    const fork = tip.clone().add(new Vector3(random(-.4,.4),random(-.4,.4),random(-.4,.4))).normalize();
    segment(bend,fork);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(twigs,3));
  const material = new LineBasicMaterial({color:cfg.color});
  const edge = EARTH.terrain.radius + 4;
  function createPass(band,index) {
    const weed = new LineSegments(geometry,material);
    weed.visible = false;
    scene.add(weed);
    let next, start, lane, size, speed, startX;
    let movementLoop;
    return time => {
      if (!weed.visible) {
        const first = start === undefined;
        if (next === undefined) {
          const delay = index === 0 ? cfg.firstNearDelay : cfg.firstOuterDelay;
          next = time + delay[0] + Math.random()*(delay[1]-delay[0]);
        }
        if (time < next) return;
        startX = first && index === 0 ? cfg.nearStartX : -edge;
        start = time;
        lane = random(...band)*EARTH.terrain.radius;
        size = random(...cfg.size);
        speed = random(...cfg.speed);
        weed.scale.setScalar(size);
        weed.visible = true;
      }
      const travel = (time-start)*speed;
      const x = startX + travel;
      if (x > edge) {
        weed.visible = false;
        movementLoop?.stop();
        movementLoop = undefined;
        next = time + cfg.pause[0] + Math.random()*(cfg.pause[1]-cfg.pause[0]);
        return;
      }
      const z = lane+.6*Math.sin(travel*.22);
      weed.position.set(x,heightAt(x,z)+size+.09*Math.abs(Math.sin(travel*2)),z);
      if (movementLoop) {
        movementLoop.setPosition(weed.position);
      } else {
        movementLoop = audio.play('tumbleweed.move', { position: weed.position, loop: true, delay: 5000 });
      }
      weed.rotation.set(.16*Math.sin(travel),0,-travel/size);
    };
  }
  const passes = cfg.lanes.map(createPass);
  return time => {
    for (const advance of passes) advance(time);
  };
}
