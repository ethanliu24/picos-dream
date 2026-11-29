import { CylinderGeometry, MathUtils, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { potDimensions } from '../../shared/props/pot.js';

export function createFaucetFill(scene, outlet) {
  const stream = new Mesh(new CylinderGeometry(0.024, 0.015, 1, 12), new MeshBasicMaterial({
    color: 0x9feaff, transparent: true, opacity: 0.84, depthWrite: false,
  }));
  const ripple = new Mesh(new RingGeometry(0.83, 1, 24).rotateX(-Math.PI / 2), new MeshBasicMaterial({
    color: 0xd1f8ff, transparent: true, depthWrite: false,
  }));
  stream.visible = ripple.visible = false;
  scene.add(stream, ripple);

  return {
    update(pot, shape, progress, seconds) {
      const { foot, top } = potDimensions(shape);
      const { liquid, radius, root } = pot;
      const level = MathUtils.lerp(0.056, top * 0.88, progress);
      // Follow the widening interior near the foot, then taper toward the mouth.
      const bellyRadius = Math.max(foot, radius + 0.008) - 0.007;
      const width = level < top * 0.44
        ? MathUtils.lerp(foot - 0.043, bellyRadius, MathUtils.smoothstep(level, 0.043, top * 0.44))
        : MathUtils.lerp(bellyRadius, radius, MathUtils.smoothstep(level, top * 0.44, top * 0.88));
      liquid.position.y = level;
      liquid.scale.set(width / radius, 1, width / radius);
      liquid.visible = true;

      const surface = root.position.y + level + 0.008;
      stream.position.set(outlet.x, (outlet.y + surface) / 2, outlet.z);
      const pulse = 1 + Math.sin(seconds * 34) * 0.14;
      stream.scale.set(pulse, Math.max(0, outlet.y - surface), pulse);
      stream.visible = true;

      const wave = (seconds * 4) % 1;
      ripple.position.set(outlet.x, surface + 0.004, outlet.z);
      ripple.scale.setScalar(width * MathUtils.lerp(0.12, 0.85, wave));
      ripple.material.opacity = 0.85 * (1 - wave);
      ripple.visible = true;
    },
    stop() {
      stream.visible = ripple.visible = false;
    },
  };
}
