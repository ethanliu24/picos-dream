import { MathUtils, Ray, Spherical, Vector3 } from 'three';

const DEFAULT_PITCH = Math.atan2(2.5 - 0.65, 4.8);
const FOLLOW_DISTANCE = Math.hypot(4.8, 2.5 - 0.65);
const FOLLOW_HEIGHT = 0.65;
const LOOK_SENSITIVITY = 0.6;
const YAW_PER_PIXEL = 0.003;
const MAX_LOOK_UP = MathUtils.degToRad(55);
const PITCH_PER_PIXEL = 0.0022;
const EYE_DAMPING = 7;
const TARGET_DAMPING = 12;
const RETURN_SECONDS = 0.45;
const TERRAIN_CLEARANCE = 0.5;
const DEFAULT_FOV = 48;

function angleDelta(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

export function createCameraRig(camera, { obstructions = [] } = {}) {
  let bounds;
  let floorHeight;
  function setObstructions(boxes) {
    bounds = boxes.map(box => box.clone().expandByScalar(0.15));
  }
  setObstructions(obstructions);
  const focus = new Vector3();
  const eyeAnchor = new Vector3();
  const followTarget = new Vector3();
  const viewTarget = new Vector3();
  const offset = new Vector3();
  const direction = new Vector3();
  const hit = new Vector3();
  const ray = new Ray(viewTarget, direction);
  const view = new Spherical();
  const destination = new Spherical();
  const transitionTarget = new Vector3();
  const transitionView = new Spherical();
  let transitionFov = DEFAULT_FOV;
  let player;
  let teleportRevision;
  let yaw = 0;
  let pitch = DEFAULT_PITCH;
  let orbitYaw = 0;
  let orbitPitch = DEFAULT_PITCH;
  let followDistance = FOLLOW_DISTANCE;
  let distance = FOLLOW_DISTANCE;
  let scriptedShot = null;
  let elapsed = 0;
  let duration = 0;
  const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let shake = null;

  camera.fov = DEFAULT_FOV;
  camera.updateProjectionMatrix();

  function reset() {
    teleportRevision = player.teleportRevision;
    focus.copy(player.position);
    focus.y += FOLLOW_HEIGHT;
    eyeAnchor.copy(focus);
    orbitYaw = yaw;
    orbitPitch = pitch;
    distance = followDistance;
    scriptedShot = null;
    shake = null;
    duration = 0;
  }

  function beginTransition(seconds) {
    transitionTarget.copy(viewTarget);
    transitionView.copy(view);
    transitionFov = camera.fov;
    duration = seconds;
    elapsed = 0;
  }

  function update(dt) {
    if (!player) return;
    if (teleportRevision !== player.teleportRevision) reset();

    const eyeBlend = 1 - Math.exp(-EYE_DAMPING * dt);
    const targetBlend = 1 - Math.exp(-TARGET_DAMPING * dt);
    followTarget.copy(player.position);
    followTarget.y += FOLLOW_HEIGHT;
    focus.lerp(followTarget, targetBlend);
    eyeAnchor.lerp(followTarget, eyeBlend);
    orbitYaw = MathUtils.lerp(orbitYaw, yaw, eyeBlend);
    orbitPitch = MathUtils.lerp(orbitPitch, pitch, eyeBlend);

    followTarget.copy(focus);
    if (scriptedShot) {
      offset.subVectors(scriptedShot.eye, scriptedShot.lookAt);
      destination.setFromVector3(offset);
    } else {
      offset.setFromSphericalCoords(followDistance, Math.PI / 2 - orbitPitch, orbitYaw);
      // Above the horizon, raise the aim point so the eye stays above the terrain.
      followTarget.y += Math.max(0, -offset.y);
      offset.add(eyeAnchor).sub(focus);
      destination.setFromVector3(offset);
    }

    elapsed = Math.min(duration, elapsed + dt);
    const progress = duration <= 0 ? 1 : scriptedShot?.ease ? scriptedShot.ease(elapsed / duration) :
      MathUtils.smoothstep(elapsed, 0, duration);
    const fov = MathUtils.lerp(transitionFov, scriptedShot?.fov ?? DEFAULT_FOV, progress);
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    viewTarget.lerpVectors(transitionTarget, scriptedShot?.lookAt ?? followTarget, progress);
    view.set(
      MathUtils.lerp(transitionView.radius, destination.radius, progress),
      MathUtils.lerp(transitionView.phi, destination.phi, progress),
      transitionView.theta + angleDelta(transitionView.theta, destination.theta) * progress,
    );

    if (!scriptedShot) {
      direction.setFromSphericalCoords(1, view.phi, view.theta);
      let clearance = view.radius;
      for (const box of bounds) {
        if (ray.intersectBox(box, hit)) {
          clearance = Math.min(clearance, hit.distanceTo(viewTarget));
        }
      }
      distance = Math.min(clearance, MathUtils.lerp(distance, view.radius, targetBlend));
      view.radius = distance;
    } else {
      distance = view.radius;
    }

    camera.position.copy(viewTarget).add(offset.setFromSpherical(view));
    if (floorHeight) {
      const ground = floorHeight(camera.position.x, camera.position.z);
      camera.position.y = Math.max(camera.position.y, ground + TERRAIN_CLEARANCE);
    }
    camera.lookAt(viewTarget);
    if (shake) {
      const fade = shake.strength?.() ?? (1 - shake.age / shake.seconds) ** 2;
      const phase = shake.age * shake.frequency * Math.PI * 2;
      camera.rotateX(shake.pitch * Math.cos(phase) * fade);
      camera.rotateY(shake.yaw * Math.sin(phase + Math.PI / 4) * fade);
      if (shake.roll) camera.rotateZ(shake.roll * Math.cos(phase * 0.71) * fade);
      if (shake.translation) {
        const kick = shake.translation * fade;
        camera.translateX(kick * Math.sin(phase * 0.83 + 0.7));
        camera.translateY(kick * Math.cos(phase) * 0.54);
        camera.translateZ(kick * Math.cos(phase * 0.42));
      }
      shake.age += dt;
      if (shake.age >= shake.seconds) shake = null;
    }
  }

  return {
    get yaw() {
      // Movement uses the horizontal heading of the view the player sees.
      const x = camera.position.x - viewTarget.x;
      const z = camera.position.z - viewTarget.z;
      return Math.hypot(x, z) > 1e-6 ? Math.atan2(x, z) : orbitYaw;
    },
    get viewPitch() {
      const horizontal = Math.hypot(camera.position.x - viewTarget.x, camera.position.z - viewTarget.z);
      return Math.atan2(viewTarget.y - camera.position.y, horizontal);
    },
    setObstructions,
    setFloorHeight(sample) { floorHeight = sample; },
    resetOrbit({ pitch: entryPitch = DEFAULT_PITCH, distance: entryDistance = FOLLOW_DISTANCE } = {}) {
      yaw = 0;
      pitch = entryPitch;
      followDistance = entryDistance;
      if (player) reset();
    },
    follow(target) {
      if (player === target) return;
      player = target;
      reset();
      update(0);
    },
    orbit(dx, dy) {
      if (scriptedShot) return;
      yaw -= dx * YAW_PER_PIXEL * LOOK_SENSITIVITY;
      pitch = MathUtils.clamp(pitch + dy * PITCH_PER_PIXEL * LOOK_SENSITIVITY, -MAX_LOOK_UP, 1.05);
    },
    shot({ eye, lookAt, seconds = RETURN_SECONDS, fov = DEFAULT_FOV, from, ease }) {
      shake = null;
      beginTransition(seconds);
      if (from) {
        transitionTarget.copy(from.lookAt);
        transitionView.setFromVector3(offset.subVectors(from.eye, from.lookAt));
        transitionFov = from.fov ?? fov;
      }
      scriptedShot = { eye: new Vector3().copy(eye), lookAt: new Vector3().copy(lookAt), fov, ease };
    },
    shake({ pitch, yaw, seconds, frequency, duringShot = false, roll = 0, translation = 0, strength }) {
      if (reducedMotion?.matches || (scriptedShot && !duringShot)) return;
      shake = { pitch, yaw, roll, translation, seconds, frequency, strength, age: 0 };
    },
    clearShake() { shake = null; },
    releaseShot(seconds = RETURN_SECONDS) {
      if (!scriptedShot) return;
      beginTransition(seconds);
      scriptedShot = null;
    },
    update,
  };
}
