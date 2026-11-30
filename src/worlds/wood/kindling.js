import { WOOD } from './settings.js';
import './kindling.css';

const { startApproachSeconds, endApproachSeconds, rampExponent, plateauProgress } = WOOD.kindling;

// Sweep around the clearing, curl in toward the pit, then loop back from the right.
const SPARKS = [
  { diameter: 70, points: [[48, 65], [32, 75], [17, 64], [12, 44], [20, 23], [35, 12], [51, 18], [66, 12]] },
  { diameter: 62, points: [[82, 25], [88, 45], [80, 65], [65, 77], [49, 87], [33, 87], [21, 70], [30, 49]] },
  { diameter: 58, points: [[45, 35], [60, 32], [73, 44], [64, 63], [50, 53], [37, 68], [49, 83], [66, 84]] },
  { diameter: 54, points: [[82, 75], [88, 56], [77, 38], [67, 19], [51, 13], [34, 23], [25, 41], [42, 48]] },
].flatMap(({ diameter, points }) => points.map(([x, y]) => ({ x, y, diameter })))
  .map((spark, index, path) => {
    const hitsToPlateau = Math.min(path.length - 1, Math.ceil(path.length * plateauProgress));
    if (index >= hitsToPlateau) return { ...spark, seconds: endApproachSeconds };
    const progress = (index / hitsToPlateau) ** rampExponent;
    return { ...spark, seconds: startApproachSeconds + (endApproachSeconds - startApproachSeconds) * progress };
  });
const OUTER_SCALE = 2.35;
const HIT_OUTER_SCALE = 1.30;
const HIT_INNER_SCALE = 0.72;
const RETRY_DELAY = 0.15;
const HIT_EFFECT_SECONDS = 0.28;
const PARTICLE_COUNT = 14;

export function openKindling(mount, { onComplete, onCancel, onHit, onMiss }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'wood-kindling';
  dialog.setAttribute('aria-label', 'Catch the sparks');
  dialog.innerHTML = `
    <div class="wood-kindling-field" tabindex="-1" autofocus>
      <span class="wood-kindling-next" aria-hidden="true"></span>
      <span class="wood-kindling-next" aria-hidden="true"></span>
      <span class="wood-kindling-next" aria-hidden="true"></span>
      <span class="wood-kindling-burst" aria-hidden="true">
        <span class="wood-kindling-ripple"></span>
      </span>
      <div class="wood-kindling-target" aria-hidden="true">
        <span class="wood-kindling-spark"></span>
        <span class="wood-kindling-ring"></span>
      </div>
    </div>
    <button type="button" data-skip aria-keyshortcuts="L"><kbd class="keycap" aria-hidden="true">L</kbd> Skip <span aria-hidden="true">›››</span></button>`;

  const target = dialog.querySelector('.wood-kindling-target');
  const spark = dialog.querySelector('.wood-kindling-spark');
  const ring = dialog.querySelector('.wood-kindling-ring');
  const previews = dialog.querySelectorAll('.wood-kindling-next');
  const burst = dialog.querySelector('.wood-kindling-burst');
  const ripple = burst.firstElementChild;
  const particles = Array.from({ length: PARTICLE_COUNT }, () => {
    const particle = document.createElement('span');
    particle.className = 'wood-kindling-particle';
    return particle;
  });
  burst.append(...particles);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;
  // Negative time is the brief pause before replaying this spark.
  let attemptTime = 0;
  let hittable = false;
  let hitAnimations = [];

  function place(element, index) {
    const { x, y, diameter } = SPARKS[index];
    element.style.setProperty('--spark-x', `${x}%`);
    element.style.setProperty('--spark-y', `${y}%`);
    element.style.setProperty('--spark-size', `${diameter}px`);
  }

  function updateRing() {
    const scale = OUTER_SCALE - (OUTER_SCALE - 1) * attemptTime / SPARKS[current].seconds;
    if (scale < HIT_INNER_SCALE) {
      attemptTime = -RETRY_DELAY;
      onMiss();
    }
    const retrying = attemptTime < 0;
    hittable = !retrying && scale <= HIT_OUTER_SCALE;
    target.toggleAttribute('data-retrying', retrying);
    target.toggleAttribute('data-hittable', hittable);
    if (!retrying) ring.style.transform = `scale(${scale})`;
  }

  function showSpark() {
    place(target, current);
    previews.forEach((preview, offset) => {
      const index = current + offset + 1;
      preview.hidden = index >= SPARKS.length;
      if (!preview.hidden) place(preview, index);
    });
    attemptTime = 0;
    updateRing();
  }

  function playHit(hit) {
    for (const animation of hitAnimations) animation.cancel();
    place(burst, hit);
    const animateParticles = !reducedMotion.matches;
    const timing = { duration: HIT_EFFECT_SECONDS * 1000, easing: 'cubic-bezier(0.12, 0.65, 0.28, 1)' };
    hitAnimations = [ripple.animate([
      { opacity: 1, transform: 'scale(1)' },
      { opacity: 0, transform: animateParticles ? 'scale(2.1)' : 'scale(1)' },
    ], timing)];
    if (!animateParticles) return;

    particles.forEach((particle, index) => {
      const angle = (index * 360 / particles.length + hit * 17) % 360;
      const distance = SPARKS[hit].diameter * (index % 2 === 0 ? 1.1 : 0.79);
      const direction = `rotate(${angle}deg)`;
      hitAnimations.push(particle.animate([
        { opacity: 1, transform: `${direction} translateX(8px) scale(1)` },
        { opacity: 0, transform: `${direction} translateX(${distance}px) scale(0.4)` },
      ], timing));
    });
  }

  spark.addEventListener('pointerdown', event => {
    if (!dialog.open || current === SPARKS.length || !event.isPrimary || event.button !== 0 || attemptTime < 0) return;
    if (!hittable) {
      attemptTime = -RETRY_DELAY;
      onMiss();
      updateRing();
      return;
    }

    onHit();
    playHit(current);
    current++;
    if (current === SPARKS.length) {
      target.hidden = true;
      attemptTime = 0;
      return;
    }
    showSpark();
  });

  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    if (current < SPARKS.length) onCancel();
  });

  showSpark();
  mount.append(dialog);
  dialog.showModal();

  return {
    update(dt) {
      attemptTime += dt;
      if (current < SPARKS.length) updateRing();
      else if (attemptTime >= HIT_EFFECT_SECONDS) onComplete();
    },
    close() {
      for (const animation of hitAnimations) animation.cancel();
      dialog.close();
      dialog.remove();
    },
  };
}
