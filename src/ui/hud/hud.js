import { Vector3 } from 'three';
import { createDialogue } from '../dialogue/dialogue.js';
import { createGuidance } from '../guidance/guidance.js';
import { createIris } from '../iris/iris.js';
import { createBanner } from '../banner/banner.js';
import markup from './hud.html?raw';
import './hud.css';

export function createHud({ mount, canvas, controls, speakLine, onPlateCovered, plateFadeInMs = 450, plateFadeOutMs = 450 }) {
  const overlay = document.createElement('div');
  overlay.className = 'dream-hud';
  overlay.innerHTML = markup;
  mount.append(overlay);

  const content = overlay.querySelector('.dream-hud-content');
  const guidanceLayer = content.querySelector('[data-hud-guidance]');
  const guidance = createGuidance({ mount: guidanceLayer });
  const arrow = guidanceLayer.querySelector('[data-arrow]');
  const objectivePoint = new Vector3();
  const viewPoint = new Vector3();
  let hasObjectivePoint = false;
  const plate = content.querySelector('[data-plate]');
  const image = plate.querySelector('img');
  const ending = content.querySelector('.dream-ending');
  const replay = ending.querySelector('[data-replay]');
  replay.addEventListener('click', () => window.location.reload());
  const wasInert = canvas.inert;
  let covered = false;
  let guidanceReady = true;

  const banner = createBanner({ mount: content.querySelector('[data-hud-banner]') });

  function updateGuidanceVisibility() {
    guidanceLayer.hidden = !guidanceReady || covered || dialogue.active;
  }

  const dialogue = createDialogue({
    mount: content.querySelector('[data-hud-dialogue]'),
    controls,
    speakLine,
    onVisibility(visible) {
      updateGuidanceVisibility();
      canvas.inert = covered || visible;
    },
  });

  const iris = createIris({
    mount: overlay.querySelector('[data-hud-transition]'),
    onCover(closed) {
      const reveal = covered && !closed;
      covered = closed;
      updateGuidanceVisibility();
      content.inert = closed;
      canvas.inert = closed || dialogue.active;
      if (reveal) {
        if (dialogue.active) dialogue.focus();
        else canvas.focus({ preventScroll: true });
      }
    },
  });

  function setObjective(text, target) {
    guidance.objective(text);
    hasObjectivePoint = Boolean(text && target);
    if (hasObjectivePoint) objectivePoint.copy(target);
    else arrow.hidden = true;
  }

  function updateDirection(camera) {
    if (!hasObjectivePoint) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) {
      arrow.hidden = true;
      return;
    }

    viewPoint.copy(objectivePoint).applyMatrix4(camera.matrixWorldInverse);
    const behind = viewPoint.z >= 0;
    const depth = Math.max(Math.abs(viewPoint.z), camera.near);
    const dx = viewPoint.x * camera.projectionMatrix.elements[0] * width / (2 * depth);
    const dy = -viewPoint.y * camera.projectionMatrix.elements[5] * height / (2 * depth);
    const limitX = Math.max(1, width / 2 - 24);
    const limitY = Math.max(1, height / 2 - 52);
    const extent = Math.max(Math.abs(dx) / limitX, Math.abs(dy) / limitY);
    const offscreen = behind || extent > 1;
    const x = offscreen ? (extent > 1e-6 ? dx / extent : 0) : dx;
    const y = offscreen ? (extent > 1e-6 ? dy / extent : limitY) : dy - 16;
    const angle = offscreen ? Math.atan2(y, x) : Math.PI / 2;

    arrow.style.left = `${width / 2 + x}px`;
    arrow.style.top = `${height / 2 + y}px`;
    arrow.style.setProperty('--arrow-angle', `${angle}rad`);
    arrow.hidden = false;
  }

  function showPlate(src, alt = '') {
    plate.hidden = !src;
    if (src) image.src = src;
    else image.removeAttribute('src');
    image.alt = alt;
  }

  function clearWorld() {
    if (!ending.hidden) {
      ending.hidden = true;
      canvas.inert = covered;
    }
    guidanceReady = false;
    updateGuidanceVisibility();
    dialogue.cancel();
    banner.clear();
    setObjective(null);
    guidance.prompt(null);
    guidance.bossHealth(null);
    showPlate(null);
    iris.clearError();
  }

  async function fadePlate(src, alt, signal) {
    signal.throwIfAborted();
    const swapPlate = () => {
      onPlateCovered?.();
      showPlate(src, alt);
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      swapPlate();
      return;
    }

    const blackout = document.createElement('div');
    blackout.className = 'dream-plate-blackout';
    blackout.setAttribute('aria-hidden', 'true');
    content.append(blackout);
    let animation;
    const cancel = () => animation?.cancel();
    signal.addEventListener('abort', cancel, { once: true });
    async function fade(from, to) {
      animation = blackout.animate([{ opacity: from }, { opacity: to }], {
        duration: to === 0 ? plateFadeInMs : plateFadeOutMs, easing: 'ease-in-out', fill: 'forwards',
      });
      await animation.finished;
      signal.throwIfAborted();
    }
    try {
      await fade(0, 1);
      swapPlate();
      const cover = animation;
      const reveal = fade(1, 0);
      cover.cancel();
      await reveal;
    } finally {
      cancel();
      blackout.remove();
      signal.removeEventListener('abort', cancel);
    }
  }

  return {
    banner: {
      activate(info, options) {
        banner.activate(info, options);
        guidanceReady = true;
        updateGuidanceVisibility();
      },
    },
    objective: setObjective,
    bossHealth: guidance.bossHealth,
    prompt: guidance.prompt,
    update: updateDirection,
    say: dialogue.say,
    choose: dialogue.choose,
    plate: showPlate,
    fadePlate,
    showEnding() {
      ending.hidden = false;
      canvas.inert = true;
      replay.focus({ preventScroll: true });
    },
    iris,
    showLoadError: iris.showLoadError,
    clearWorld,
    dispose() {
      clearWorld();
      iris.dispose();
      overlay.remove();
      canvas.inert = wasInert;
    },
  };
}
