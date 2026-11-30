import { AdditiveBlending, CanvasTexture, LatheGeometry, Mesh, MeshStandardMaterial, RepeatWrapping, Sprite, SpriteMaterial, SRGBColorSpace, Vector2 } from "three";

export function createPaintedTexture({ base, fleck, repeat = 1, anisotropy = 1, random }) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;

  const ctx = canvas.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 19000; i++) {
    ctx.globalAlpha = random(0.015, 0.12);
    ctx.fillStyle = i % 3 === 0 ? fleck : '#fffbe5';
    ctx.beginPath();
    ctx.ellipse(random(0, size), random(0, size), random(0.3, 3), random(0.3, 1.4), random(0, 6), 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.anisotropy = anisotropy;
  return texture;
}

let glowTexture = null;
export function getGlowTexture() {
  if (glowTexture) {
    return glowTexture;
  }

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;

  const ctx = canvas.getContext('2d');

  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.2, 'rgba(255, 255, 255, 0.9)');
  gradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.22)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  glowTexture = new CanvasTexture(canvas);
  return glowTexture;
}

export function addHalo(parent, position, size, color, opacity = 0.35) {
  const halo = new Sprite(
    new SpriteMaterial({
      map: getGlowTexture(),
      color,
      opacity,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: AdditiveBlending,
    })
  );
  halo.position.set(...position);
  halo.scale.setScalar(size);
  parent.add(halo);
  return halo;
}

export function addMesh(parent, geometry, material, position = [0, 0, 0], { shadows = true } = {}) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.castShadow = shadows;
  mesh.receiveShadow = shadows;
  parent.add(mesh);
  return mesh;
}

const materialCache = new Map();
export function standardMaterial(color, { roughness = 0.9, glow = 0 } = {}) {
  const key = `${color}|${roughness}|${glow}`;
  if (!materialCache.has(key)) {
    materialCache.set(
      key,
      new MeshStandardMaterial({
        color, roughness, emissive: color, emissiveIntensity: glow
      }),
    );
  }
  return materialCache.get(key);
}

export function latheGeometry(profile, segments = 16) {
  const points = profile.map(([radius, height]) => new Vector2(radius, height));
  return new LatheGeometry(points, segments);
}
