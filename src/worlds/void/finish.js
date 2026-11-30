import { Group, Vector3 } from 'three';
import { WIZARD_COLLAPSE_ANGLE } from '../../shared/actors/wizard.js';
import { createEssence } from '../../shared/props/essence.js';
import { createFinisherCinematic } from './finisher-cinematic.js';
import { VOID_BOSS_END } from './lines.js';
import { ground, walkRadius } from './surface.js';

export function createFinish(scene, wizard, ctx, keepInside) {
  const { controls, interactions, player, progress, signal, travel, ui } = ctx;
  const cinematic = createFinisherCinematic(scene, wizard, ctx, keepInside);
  const essences = new Group();
  const sun = createEssence('sun');
  const moon = createEssence('moon');
  sun.root.position.x = -0.37;
  moon.root.position.x = 0.37;
  essences.add(sun.root, moon.root);
  essences.visible = false;
  scene.add(essences);

  const pickup = new Vector3();
  const unregister = [];
  let phase = 'waiting';
  let elapsed = 0;
  let release;

  function setPhase(next) {
    phase = next;
    elapsed = 0;
  }

  function positionPickup() {
    pickup.set(0, 0, wizard.scale.x * 0.53 + 0.48).applyAxisAngle(wizard.up, wizard.rotation.y).add(wizard.position);
    if (Math.hypot(pickup.x, pickup.z) > walkRadius - 0.2) pickup.negate().addScaledVector(wizard.position, 2);
    keepInside(pickup);
    ground(pickup);
  }

  function showPickup() {
    setPhase('pickup');
    positionPickup();
    essences.position.copy(pickup).y += 0.72;
    essences.rotation.y = wizard.rotation.y;
    essences.visible = true;
    ui.objective('Collect Sun and Moon Essence', pickup);
  }

  function showCapture() {
    setPhase('capture');
    positionPickup();
    essences.visible = false;
    ui.objective('Bring the Wizard home', pickup);
  }

  function stopPose() {
    player.setPose('idle');
    release?.();
    release = undefined;
  }

  return {
    enter() {
      unregister.push(
        interactions.register({
          id: 'void-essences', point: pickup, label: 'Collect both essences', enabled: () => phase === 'pickup',
          run() { if (progress.apply('takeEssences').changed) showCapture(); },
        }),
        interactions.register({
          id: 'void-capture', point: pickup, label: 'Grab the Wizard', enabled: () => phase === 'capture',
          run() {
            setPhase('grab');
            release = controls.acquire('story');
            player.setPose('interact');
            ui.objective(null);
          },
        }),
      );
      const snapshot = progress.read();
      if (snapshot.wizard === 'unconscious' || snapshot.wizard === 'home') {
        ground(wizard.position.set(0, 0, -1.8));
        wizard.rotation.z = WIZARD_COLLAPSE_ANGLE;
        if (snapshot.wizard === 'home') setPhase('return');
        else if (snapshot.completed.includes('moon')) showCapture();
        else showPickup();
        return true;
      }
      return false;
    },
    skipFight() {
      if (!progress.apply('defeatWizard').changed) return false;
      wizard.rotation.z = WIZARD_COLLAPSE_ANGLE;
      ground(wizard.position);
      showPickup();
      return true;
    },
    grade: cinematic.grade,
    gradeCenter: cinematic.gradeCenter,
    start() {
      release = controls.acquire('story');
      cinematic.start();
      setPhase('slash');
    },
    update(dt) {
      elapsed += dt;
      if (phase === 'slash') {
        if (!cinematic.update(dt)) return;
        stopPose();
        setPhase('dialogue');
        if (!progress.apply('defeatWizard').changed) return;
        void ui.say(VOID_BOSS_END, signal).then(() => {
          if (!signal.aborted) showPickup();
        }).catch(error => {
          if (!signal.aborted) console.error('Void finisher dialogue failed', error);
        });
      } else if (phase === 'pickup') {
        essences.position.y = pickup.y + 0.72 + Math.sin(elapsed * 3) * 0.09;
        sun.root.position.y = Math.sin(elapsed * 2.4) * 0.045;
        moon.root.position.y = Math.sin(elapsed * 1.8 + 1.4) * 0.06;
        sun.animate(elapsed);
        moon.animate(elapsed + 0.9);
      } else if (phase === 'grab' && elapsed >= 0.34) {
        stopPose();
        if (progress.apply('bringWizardHome').changed) setPhase('return');
        else showCapture();
      } else if (phase === 'return' && travel.returnHome()) {
        setPhase('leaving');
      }
    },
    exit() {
      for (const remove of unregister) remove();
      cinematic.stop();
      stopPose();
    },
  };
}
