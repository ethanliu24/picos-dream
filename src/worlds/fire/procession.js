import { Color, CylinderGeometry, Float32BufferAttribute, Matrix4, MeshStandardMaterial, Quaternion, Euler, SphereGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRandom } from '../../shared/helpers/random.js';
import { fireStyle as style } from './settings.js';
import { terrainHeight, walkBounds } from './terrain.js';

// Painted silk panels share one lit, vertex-colored mesh per animal silhouette.
function animalLantern(species) {
  const panels = [], ball = new SphereGeometry(1, 16, 10);
  const { ivory, lacquer, gold, cinnabar } = style;
  function panel(color, x, y, z, w, h, d, tilt = 0) {
    const geometry = ball.clone();
    geometry.applyMatrix4(new Matrix4().compose(new Vector3(x,y,z),
      new Quaternion().setFromEuler(new Euler(0,0,tilt)), new Vector3(w,h,d)));
    const tint = new Color(color);
    const colors = new Float32BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i,tint.r,tint.g,tint.b);
    geometry.setAttribute('color', colors);
    panels.push(geometry);
  }

  if (species === 'hare') {
    panel(ivory, 0,0,0, .5,.38,.31);
    panel(lacquer, .25,.15,0, .25,.28,.32,-.3); // silk collar
    panel(ivory, .37,.37,0, .28,.26,.24);
    panel(ivory, -.46,.08,0, .15,.15,.14);
    for (const side of [-1,1]) {
      panel(ivory, .31,.71,side*.1, .091,.33,.076,.23);
      panel(cinnabar, .32,.73,side*.15, .058,.24,.04,.23);
      panel(style.procession.eye, .49,.42,.195*side, .041,.045,.025);
      panel(ivory, -.14,-.27,side*.17, .28,.12,.16);
      panel(gold, .31,.07,side*.28, .062,.072,.04);
    }
  } else {
    panel(cinnabar, 0,.12,0, .59,.32,.21);
    panel(gold, .27,.13,0, .13,.303,.217); // gilded gill
    panel(ivory, .42,.13,0, .23,.23,.18);
    for (const side of [-1,1]) {
      panel(cinnabar, -.59,.12+side*.145,0, .33,.12,.07,-side*.57);
      panel(gold, -.07,.04,side*.17, .23,.075,.12,.38);
      panel(style.procession.eye, .49,.2,side*.15, .049,.05,.03);
    }
    panel(gold, -.1,.41,0, .26,.095,.05,-.16);
  }
  const geometry = mergeGeometries(panels);
  for (const part of panels) part.dispose();
  ball.dispose();
  return geometry;
}

export function addProcession(add, reserved) {
  const cfg = style.procession, rand = createRandom(style.seed);
  const animals = [animalLantern('hare'), animalLantern('carp')];
  const paper = new MeshStandardMaterial({ vertexColors: true, roughness: cfg.paperRoughness });
  // Light through the paper retains each panel's dyed color.
  paper.onBeforeCompile = shader => {
    shader.uniforms.paperGlow = { value: style.glow.animalPaper };
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float paperGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * paperGlow;');
  };
  const shaft = new CylinderGeometry(1,1,1,10);
  const post = new MeshStandardMaterial({ color: style.ink });
  const silk = new MeshStandardMaterial({ color: style.cinnabar, emissive: style.cinnabar, emissiveIntensity: style.glow.tassel });
  const { minX,maxX,minZ,maxZ } = walkBounds;
  for (let col = minX + cfg.spacing/2; col < maxX; col += cfg.spacing) {
    for (let row = minZ + cfg.spacing/2; row < maxZ; row += cfg.spacing) {
      const x = col + rand(-cfg.jitter,cfg.jitter), z = row + rand(-cfg.jitter,cfg.jitter);
      if ((Math.abs(x) < cfg.routeClearance && z > -17 && z < 9) || reserved(x,z)) continue;
      const scale = rand(...cfg.scale), y = terrainHeight(x,z), h = cfg.postHeight * scale;
      const yaw = rand(0,Math.PI*2), length = cfg.tasselLength * scale;
      add(shaft,post,x,y+h/2,z,cfg.postRadius*scale,h,cfg.postRadius*scale);
      add(animals[rand() < cfg.hareFraction ? 0 : 1],paper,x,y+h+.23*scale,z,scale,scale,scale,0,yaw);
      add(shaft,silk,x+.36*scale*Math.cos(yaw),y+h-length/2,z-.36*scale*Math.sin(yaw),cfg.tasselRadius*scale,length,cfg.tasselRadius*scale);
    }
  }
}
