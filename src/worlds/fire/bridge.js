import { streamCenter, streamWidth } from './candle-stream.js';
import { terrainHeight } from './terrain.js';
import { fireStyle } from './settings.js';

const style = fireStyle.bridge;
const z = style.z;
const x = streamCenter(z);
const span = 2 * (streamWidth(z) + style.bankOverlap);

function deckHeight(t) {
  const bank = terrainHeight(x + (t - 0.5) * span, z);
  return bank + style.endHeight + Math.sin(t * Math.PI) * style.archHeight;
}

export function festivalFloorHeight(worldX, worldZ) {
  const t = (worldX - x) / span + 0.5;
  if (Math.abs(worldZ - z) <= style.width / 2 && t >= 0 && t <= 1) return deckHeight(t);
  return terrainHeight(worldX, worldZ);
}

export function addBridge(add, { box, cylinder, sphere, timber, red, gold, lantern }) {
  const boards = 12, railPosts = 8;
  for (let i = 0; i < boards; i++) {
    const left = deckHeight(i / boards), right = deckHeight((i + 1) / boards);
    const cx = x + ((i + 0.5) / boards - 0.5) * span;
    const tilt = Math.atan2(right - left, span / boards);
    const y = (left + right) / 2;
    add(box,timber,cx,y-.09,z,span/boards,.16,style.width,0,0,tilt);
    add(box,gold,cx,y-.009,z,span/boards*.93,.018,style.width*.93,0,0,tilt);
  }
  for (const side of [-1,1]) {
    const edge = z + side * (style.width / 2 + .08);
    for (let i = 0; i < railPosts; i++) {
      const t = i / (railPosts - 1), cx = x + (t-.5)*span, y = deckHeight(t);
      add(cylinder,red,cx,y+.4,edge,.065,.8,.065);
      add(sphere,gold,cx,y+.84,edge,.09,.09,.09);
      if (i === 0) continue;
      const previous = deckHeight((i-1)/(railPosts-1));
      const dx = span/(railPosts-1), dy = y-previous;
      add(box,timber,cx-dx/2,(previous+y)/2+.73,edge,Math.hypot(dx,dy),.1,.09,0,0,Math.atan2(dy,dx));
    }
    for (const t of [.05,.5,.95]) {
      const cx = x+(t-.5)*span, y = deckHeight(t);
      add(cylinder,timber,cx,y+.8,edge,.07,1.6,.07);
      add(box,gold,cx,y+1.6,edge,.48,.07,.07);
      lantern(cx,y+1.85,edge,.57);
    }
  }
}
