import { Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import { FIRE } from './settings.js';

function createRavenMaterials() {
  return {
    sphere: new SphereGeometry(1, 12, 8),
    feathers: new MeshStandardMaterial({ color: 0x272232, roughness: 0.82 }),
    tips: new MeshStandardMaterial({ color: 0x171520, roughness: 0.9 }),
    beak: new MeshStandardMaterial({ color: 0x37303b, roughness: 0.7 }),
  };
}

function createRaven({ sphere, feathers, tips, beak }) {
  const root = new Group();
  root.name = 'Raven';
  const body = new Group();
  root.add(body);

  function oval(parent, material, position, size) {
    const mesh = new Mesh(sphere, material);
    mesh.position.set(...position);
    mesh.scale.set(...size);
    parent.add(mesh);
  }

  oval(body, feathers, [0, 0, 0], [0.18, 0.085, 0.095]);
  oval(body, feathers, [-0.14, 0.045, 0], [0.095, 0.065, 0.064]);
  oval(body, beak, [-0.23, 0.029, 0], [0.07, 0.027, 0.038]);
  oval(body, tips, [0.19, -0.014, 0], [0.14, 0.024, 0.068]);

  const [left, right] = [-1, 1].map(side => {
    const wing = new Group();
    wing.position.z = side * 0.035;
    oval(wing, feathers, [0, 0, side * 0.15], [0.115, 0.032, 0.22]);
    oval(wing, tips, [0.043, 0, side * 0.33], [0.086, 0.022, 0.125]);
    body.add(wing);
    return wing;
  });
  return {
    root,
    pose(flap, bank = 0) {
      body.rotation.x = bank;
      left.rotation.x = -flap;
      right.rotation.x = flap;
    },
  };
}

export function createRavenFlyby({ forward, audio }) {
  const { root, pose } = createRaven(createRavenMaterials());
  const speck = new Mesh(new SphereGeometry(0.047, 12, 8), new MeshStandardMaterial({ color: 0xfff8df }));
  speck.name = 'Falling speck';
  let flyby;
  let drop;
  return {
    root, speck,
    fly(origin, time) {
      root.position.set(origin.x + 3.1 - time * 2.8, origin.y + 1.62, origin.z + forward);
      flyby ??= audio.play('fire.raven.flyby', { position: root.position });
      flyby.setPosition(root.position);
      pose(Math.sin(time * 21) * 0.72);

      const fall = Math.max(0, time - 0.95);
      speck.visible = fall > 0 && fall < 1.22;
      speck.position.set(origin.x + 0.44, origin.y + 1.53 - fall * fall * 2.5, origin.z + forward);
      if (speck.visible) {
        drop ??= audio.play('fire.raven.drop', { position: speck.position });
        drop.setPosition(speck.position);
      }
    },
  };
}

export function createSkyRavens(scene, center, summitHeight) {
  const { x, z } = center;
  const { minSummitClearance, heightSpacing, bobHeight } = FIRE.ravens;
  const materials = createRavenMaterials();
  const orbits = FIRE.ravens.orbits.map(orbit => ({
    ...orbit,
    birds: Array.from({ length: orbit.count }, (_, i) => {
      const bird = createRaven(materials);
      bird.root.scale.setScalar(orbit.scale * (1 + i * 0.06));
      scene.add(bird.root);
      return bird;
    }),
  }));

  return elapsed => {
    for (const { birds, radius, heightAboveSummit, speed, phase } of orbits) {
      const baseHeight = summitHeight + Math.max(heightAboveSummit, minSummitClearance + bobHeight);
      const direction = Math.sign(speed);
      birds.forEach(({ root, pose }, i) => {
        const angle = phase + i * 2 * Math.PI / birds.length + elapsed * speed;
        const pathRadius = radius + i * 4;
        root.position.set(
          x + Math.cos(angle) * pathRadius,
          baseHeight + i * heightSpacing + Math.sin(angle * 2) * bobHeight,
          z + Math.sin(angle) * pathRadius,
        );
        root.rotation.y = direction * Math.PI / 2 - angle;
        const wingbeat = elapsed * (8 + i * 0.35) + i * 2;
        const glide = 0.55 + 0.45 * Math.sin(elapsed * 0.75 + i * 1.7);
        pose(Math.sin(wingbeat) * 0.65 * glide, direction * 0.22);
      });
    }
  };
}
