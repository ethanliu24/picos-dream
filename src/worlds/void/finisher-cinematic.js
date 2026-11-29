import { MathUtils, Vector3, Vector4 } from 'three';
import { WIZARD_COLLAPSE_ANGLE } from '../../shared/actors/wizard.js';
import { createFinisherEffects } from './finisher-effects.js';
import { VOID } from './settings.js';
import { floorHeight, ground, walkRadius } from './surface.js';

const clamp = t => MathUtils.clamp(t, 0, 1);
const outCubic = t => 1 - (1 - t) ** 3;

function bezierCoordinate(t, a, b) {
  const inverse = 1 - t;
  return 3 * inverse ** 2 * t * a + 3 * inverse * t ** 2 * b + t ** 3;
}

export function createFinisherCinematic(scene, wizard, { audio, camera, player, viewCamera }, keepInside) {
  const tuning = VOID.finisher;
  const fx = createFinisherEffects(scene, viewCamera, tuning.effects);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const start = new Vector3();
  const end = new Vector3();
  const forward = new Vector3();
  const right = new Vector3();
  const frame = new Vector3();
  const strikePoint = new Vector3();
  const ribbonCenter = new Vector3();
  const sunPoint = new Vector3();
  const sunTravel = new Vector3();
  const airborne = new Vector3();
  const grade = new Vector4(0, 0, 0, 0);
  const gradeCenter = new Vector3();
  const grip = player.attachPoint('grip');
  let blade;
  let rest;
  let elapsed = 0;
  let phase = 'idle';
  let reduced;
  let flightProgress = 0;

  function flightEase(time) {
    if (time <= 0 || time >= 1) return clamp(time);
    const [x1, y1, x2, y2] = tuning.flightBezier;
    let lower = 0;
    let upper = 1;
    // Solve for the curve's x coordinate to match CSS cubic-bezier timing.
    for (let i = 0; i < 20; i++) {
      const t = (lower + upper) * 0.5;
      if (bezierCoordinate(t, x1, x2) < time) lower = t;
      else upper = t;
    }
    return bezierCoordinate((lower + upper) * 0.5, y1, y2);
  }

  // Keep Zodiac's paired start/end shots in the duel's local coordinates.
  function shotPoint(look, side, along, rise, fov) {
    const aspectScale = Math.max(1, 0.94 / viewCamera.aspect);
    const eye = look.clone().addScaledVector(right, side * aspectScale)
      .addScaledVector(forward, along * aspectScale);
    eye.y = Math.max(look.y + rise * aspectScale, floorHeight(eye.x, eye.z) + 0.42);
    return { eye, lookAt: look, fov };
  }

  function introShot() {
    const look = start.clone();
    look.y += 0.86;
    camera.shot({
      ...shotPoint(look, 1.92, 1.43, -0.26, 43),
      from: shotPoint(look, 2.9, 1.48, 0.06, 50),
      seconds: tuning.intro,
    });
  }

  function roarShot() {
    const look = start.clone();
    look.y += 0.80;
    camera.shot({
      ...shotPoint(look, 1.65, 1.67, -0.27, 42),
      from: shotPoint(look, 2.1, 2.28, -0.27, 55),
      seconds: tuning.roar,
    });
  }

  function solarShot() {
    const look = sunPoint.clone();
    look.y -= 1.55;
    const from = shotPoint(look, 4.3, -4.6, -5.2, 62);
    camera.shot({ ...shotPoint(look, -2.2, -5.8, -4.8, 54), from, seconds: tuning.solarCharge });
  }

  function flightOpeningShot() {
    const high = airborne.clone().lerp(sunPoint, 0.52);
    return shotPoint(high, 6.2, -4.1, 1.7, 50);
  }

  function diveShot() {
    const look = strikePoint.clone();
    look.y += 0.66;
    camera.shot({
      ...shotPoint(look, 6.9, -3.8, 2.05, 42),
      from: flightOpeningShot(),
      seconds: tuning.flightDuration,
      ease: flightEase,
    });
    camera.shake({
      ...tuning.flightShake,
      duringShot: true,
      seconds: tuning.flightDuration + 0.05,
      strength: () => flightProgress ** 1.22,
    });
  }

  function impactShot() {
    const look = wizard.position.clone().lerp(strikePoint, 0.62);
    look.y = wizard.position.y + wizard.scale.y * 0.49;
    const distance = Math.max(6.2, wizard.scale.x * 1.35);
    camera.shot({ ...shotPoint(look, distance, -3.1, 0.95, 44), seconds: 0 });
  }

  function collapseShot() {
    const look = frame.clone();
    look.y += wizard.scale.y * 0.41;
    const scale = wizard.scale.x / 4.68;
    const distance = Math.max(7.7 * scale, end.distanceTo(wizard.position) + 3.65);
    if (reduced) {
      camera.shot({ ...shotPoint(look, distance * 0.88, -4.4, 1.15, 52), seconds: 0 });
      return;
    }
    camera.shot({
      ...shotPoint(look, distance * 1.45, -7.7, 5.15, 57),
      from: shotPoint(look, distance * 0.92, -4.7, 2.7, 65),
      seconds: tuning.collapse + tuning.settle,
    });
  }

  function setGrip(draw, swing) {
    if (!grip) return;
    grip.rotation.set(
      rest.x - 0.74 * draw + 0.64 * swing,
      rest.y + 0.43 * draw - 1.25 * swing,
      rest.z + 0.72 * draw - 1.84 * swing,
      rest.order,
    );
  }

  function begin(next) {
    phase = next;
    elapsed = 0;
  }

  function stageRunway(currentDistance) {
    const insetRadius = Math.max(0, walkRadius - tuning.arenaInset);
    const bossDistance = Math.hypot(wizard.position.x, wizard.position.z);
    const along = wizard.position.dot(forward);
    const runway = along + Math.sqrt(Math.max(0, along ** 2 + insetRadius ** 2 - bossDistance ** 2));
    const distance = Math.max(currentDistance, tuning.launchDistance);
    // Turn the shot across the arena when the player triggered the finisher with the rim at their back.
    if (runway < tuning.launchDistance && bossDistance > 0.001) {
      forward.copy(wizard.position).setY(0).normalize();
      start.copy(wizard.position).addScaledVector(forward, -Math.min(distance, bossDistance + insetRadius));
    } else {
      start.copy(wizard.position).addScaledVector(forward, -Math.min(distance, Math.max(0, runway)));
    }
    ground(start);
    player.position.copy(start);
  }

  function startShot() {
    reduced = reducedMotion.matches;
    rest = grip?.rotation.clone();
    blade = grip?.children.find(child => child.userData.kind === 'sword');
    player.stopMotion();
    ground(player.position);
    player.setPose('interact');

    start.copy(player.position);
    forward.subVectors(wizard.position, start).setY(0);
    const currentDistance = forward.length();
    if (forward.lengthSq() < 0.001) forward.set(0, 0, -1);
    forward.normalize();
    if (!reduced) stageRunway(currentDistance);
    right.set(forward.z, 0, -forward.x);
    if (right.dot(wizard.position) > 0) right.negate();
    player.root.rotation.y = Math.atan2(forward.x, forward.z);
    wizard.rotation.y = Math.atan2(-forward.x, -forward.z);

    const bodyRadius = wizard.scale.x * VOID.boss.bodyRadius;
    end.copy(start);
    if (!reduced) {
      end.copy(wizard.position).addScaledVector(forward, -bodyRadius * 0.86)
        .addScaledVector(right, bodyRadius * 0.94);
      keepInside(end);
      ground(end);
    }
    frame.copy(wizard.position).lerp(end, 0.30);
    strikePoint.copy(wizard.position).addScaledVector(forward, -bodyRadius * 0.66);
    strikePoint.y += wizard.scale.y * 0.35;

    sunPoint.copy(start).addScaledVector(forward, 1.35);
    sunPoint.y += tuning.sunHeight;
    airborne.copy(start).addScaledVector(forward, -0.72);
    keepInside(airborne);
    ground(airborne).y += tuning.leapHeight;
    if (reduced) collapseShot();
    else introShot();
    audio?.play('void.finisher.charge');
    begin('intro');
  }

  function stop() {
    if (phase === 'idle') return;
    fx.hide();
    grade.set(0, 0, 0, 0);
    if (rest) grip.rotation.copy(rest);
    camera.releaseShot(reduced ? 0 : 0.40);
    begin('idle');
  }

  function update(dt) {
    elapsed += dt;
    if (phase === 'intro') {
      const t = clamp(elapsed / (reduced ? tuning.reducedCharge : tuning.intro));
      setGrip(outCubic(t), 0);
      fx.charge(player.position, blade, t, reduced);
      if (!reduced) grade.set(outCubic(t), 0, 0, 0);
      if (t === 1) {
        fx.clearCharge();
        if (reduced) begin('swing');
        else {
          roarShot();
          audio?.play('void.finisher.impact', { gain: 0.65 });
          begin('roar');
        }
      }
    } else if (phase === 'roar') {
      fx.roar(start, elapsed);
      const t = clamp(elapsed / tuning.roar);
      grade.z = Math.sin(t * Math.PI * 4) ** 2 * 0.44;
      setGrip(0.75 + 0.25 * t, 0);
      if (t === 1) {
        solarShot();
        audio?.play('void.finisher.charge');
        begin('solar');
      }
    } else if (phase === 'solar') {
      const t = clamp(elapsed / tuning.solarCharge);
      fx.roar(start, tuning.roar + elapsed);
      fx.solar(sunPoint, 0.24 + 2.25 * outCubic(t), elapsed, true);
      gradeCenter.copy(sunPoint);
      grade.w = 0.13 * Math.sin(Math.PI * t);
      setGrip(1.3, 0);
      grade.z = t * 0.26;
      if (t === 1) {
        grade.w = 0;
        camera.shot({ ...flightOpeningShot(), seconds: tuning.lift });
        fx.clearCharge();
        begin('lift');
      }
    } else if (phase === 'lift') {
      const t = clamp(elapsed / tuning.lift);
      player.position.lerpVectors(start, airborne, outCubic(t));
      fx.solar(sunPoint, 2.49, tuning.solarCharge + elapsed, false);
      if (t === 1) {
        flightProgress = 0;
        diveShot();
        begin('flight');
      }
    } else if (phase === 'flight' || phase === 'swing') {
      const t = clamp(elapsed / (reduced ? tuning.reducedSwing : tuning.flightDuration));
      const travel = reduced ? t : flightEase(t);
      if (!reduced) {
        const speed = 0.08 + 0.92 * travel ** 1.35;
        if (flightProgress < 0.55 && travel >= 0.55) audio?.play('void.finisher.sweep');
        flightProgress = travel;
        player.position.lerpVectors(airborne, end, travel);
        player.position.y = Math.max(player.position.y, floorHeight(player.position.x, player.position.z));
        sunTravel.copy(sunPoint).lerp(strikePoint, travel);
        fx.solar(sunTravel, 2.49, tuning.solarCharge + tuning.lift + elapsed, false);
        fx.solarTrail(sunPoint, sunTravel, speed);
        gradeCenter.copy(sunTravel);
        grade.set(1, 0, speed * 0.30, MathUtils.smoothstep(travel, 0.25, 1));
      }
      const swing = outCubic(reduced ? t : MathUtils.smoothstep(travel, 0.53, 1));
      setGrip(1, swing);
      ribbonCenter.copy(strikePoint).lerp(player.position, reduced ? 0.45 : 0.16);
      ribbonCenter.y += 0.33;
      fx.sweep(ribbonCenter, swing, reduced ? 1.28 : 2.05, 0.95);
      if (t === 1) startImpact();
    } else if (phase === 'hit') {
      const t = clamp(elapsed / tuning.hitStop);
      const ink = MathUtils.smoothstep(t, tuning.inkFrameFraction, Math.min(1, tuning.inkFrameFraction + 0.27));
      grade.y = MathUtils.lerp(-0.95, 0.95, ink);
      fx.contact(strikePoint, 2 + ink * 0.62, 0.53 + ink * 0.36);
      if (elapsed >= tuning.hitStop) beginCollapse();
    } else if (phase === 'collapse') {
      const fall = clamp(elapsed / tuning.collapse);
      const fade = clamp(elapsed / (tuning.collapse + (reduced ? 0.28 : tuning.settle)));
      wizard.rotation.z = WIZARD_COLLAPSE_ANGLE * MathUtils.smoothstep(fall, -0.16, 1);
      setGrip(1 - outCubic(fall), 1 - outCubic(fall));
      fx.sweep(ribbonCenter, 1, reduced ? 1.28 : 2.05, 0.95 * (1 - clamp(fall * 4)) ** 2);
      fx.impact(wizard.position, strikePoint, fall, reduced, tuning.shockwaveRadius);
      if (!reduced) {
        fx.solarBurst(strikePoint, wizard.position, elapsed);
        if (elapsed > 0.36) fx.embers(wizard.position, elapsed, 0.55 * Math.sin(fade * Math.PI));
        const punch = (1 - clamp(elapsed / 0.36)) ** 2;
        fx.contact(strikePoint, 2.6 + outCubic(clamp(elapsed / 0.42)) * 2.2, punch);
        grade.set(1 - MathUtils.smoothstep(fade, 0.68, 1), 0, punch, punch);
      }
      if (fade === 1) {
        stop();
        return true;
      }
    }
    return false;
  }

  function startImpact() {
    if (reduced || tuning.hitStop <= 0) {
      beginCollapse();
      return;
    }
    fx.hide();
    impactShot();
    gradeCenter.copy(strikePoint);
    grade.set(1, -0.95, 0, 0);
    wizard.rotation.z = WIZARD_COLLAPSE_ANGLE * 0.052;
    fx.contact(strikePoint, 2, 0.53);
    audio?.play('void.finisher.crack');
    begin('hit');
  }

  function beginCollapse() {
    ground(player.position);
    fx.hide();
    if (!reduced) {
      collapseShot();
      camera.shake({ ...tuning.impactShake, duringShot: true });
      gradeCenter.copy(strikePoint);
      grade.set(1, 0, 1, 1);
    }
    audio?.play('void.finisher.impact');
    begin('collapse');
  }

  return { start: startShot, update, stop, grade, gradeCenter };
}
