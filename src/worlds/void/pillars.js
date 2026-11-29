import {
  CanvasTexture, Color, Float32BufferAttribute, InstancedMesh, LatheGeometry,
  MeshStandardMaterial, Object3D, RepeatWrapping, SRGBColorSpace, Vector2,
} from 'three';
import { VOID } from './settings.js';

// One tile per facet. The hour diamond, fine ticks, and paired bands echo the dial.
function pillarInlay() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 128, 512);
  function line(color, width, points) {
    ctx.strokeStyle = ctx.shadowColor = color;
    ctx.lineWidth = width;
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.stroke();
  }
  const { sunMark, moonMark } = VOID.arena;
  line(sunMark, 5, [[-2, 108], [130, 108]]);
  line(moonMark, 3, [[-2, 118], [130, 118]]);
  line(sunMark, 4, [[64, 136], [64, 171], [100, 225], [64, 279]]);
  line(moonMark, 4, [[64, 171], [28, 225], [64, 279], [64, 366]]);
  line(sunMark, 5, [[64, 210], [72, 225], [64, 240], [56, 225], [64, 210]]);
  for (let i = 0; i < 8; i++) line(moonMark, 3, [[8+i*16, 390], [8+i*16, i%2 ? 397 : 405]]);
  line(sunMark, 5, [[-2, 415], [130, 415]]);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.repeat.x = 8;
  texture.anisotropy = 4;
  return texture;
}

export function addPillars(deck) {
  const {
    radius, relief, pillarCount, pillarHeight, pillarWidth, glow,
    shortPillars, shortPillarHeight, shortPillarWidth,
  } = VOID.arena;
  const count = Math.max(1, Math.round(pillarCount));
  // A buried foot, stepped plinth, tapered shaft and pointed crown.
  const profile = [
    [0,-0.18], [0.64,-0.18], [0.64,0.055], [0.53,0.09], [0.53,0.16],
    [0.40,0.20], [0.33,0.72], [0.46,0.75], [0.46,0.81], [0.35,0.84], [0,1],
  ];
  const geometry = new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 8);
  const { uv } = geometry.attributes;
  const colors = [], tint = new Color();
  for (let i = 0; i < uv.count; i++) {
    const row = i % profile.length;
    uv.setY(i, profile[row][1]);
    tint.set(row < 4 || row === 7 ? '#736780' : row >= 9 ? '#bdadcd' : '#e1d9e8');
    colors.push(tint.r, tint.g, tint.b);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const pillars = new InstancedMesh(geometry, new MeshStandardMaterial({
    vertexColors: true, flatShading: true, roughness: 0.56,
    emissive: 0xffffff, emissiveMap: pillarInlay(), emissiveIntensity: glow,
  }), count * (shortPillars ? 2 : 1));
  const transform = new Object3D();
  function place(index, angle, height, width) {
    const rim = radius * 0.978;
    transform.position.set(rim * Math.sin(angle), relief, rim * Math.cos(angle));
    transform.rotation.y = angle + Math.PI / 8;
    transform.scale.set(width, height, width);
    transform.updateMatrix();
    pillars.setMatrixAt(index, transform.matrix);
  }
  const step = 2 * Math.PI / count;
  for (let i = 0; i < count; i++) {
    place(i, (i + 0.5) * step, pillarHeight, pillarWidth);
    if (shortPillars) place(count + i, (i + 1) * step, shortPillarHeight, shortPillarWidth);
  }
  deck.add(pillars);
}
