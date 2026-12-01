import { GRAPHEMES_PER_SECOND } from '../../shared/dialogue-timing.js';
import markup from './dialogue.html?raw';
import './dialogue.css';
import { SPIRIT_LABEL } from '../../player/spirit.js';

const VOICE_INTERVAL_MS = 65;
const VOICE_RELEASE_SECONDS = 0.01;
const VOICED_GRAPHEME = /[\p{L}\p{N}]/u;
const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function createDialogue({ mount, controls, onVisibility, speakLine }) {
  mount.insertAdjacentHTML('beforeend', markup);
  const panel = mount.querySelector('[data-dialogue]');
  const label = panel.querySelector('[data-dialogue-label]');
  const line = panel.querySelector('[data-line]');
  const revealed = line.querySelector('[data-revealed]');
  const unrevealed = line.querySelector('[data-unrevealed]');
  const announcement = panel.querySelector('[data-announcement]');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const advance = panel.querySelector('[data-continue]');
  const choices = panel.querySelector('[data-choices]');
  const choiceTemplate = panel.querySelector('[data-choice]');
  let active;

  function focus() {
    (choices.firstElementChild ?? panel).focus({ preventScroll: true });
  }

  function run(signal, setup) {
    if (signal?.aborted) return Promise.reject(signal.reason);
    cancel();
    const release = controls.acquire('dialogue');
    const previous = document.activeElement;
    const listeners = new AbortController();
    const options = { signal: listeners.signal };

    return new Promise((resolve, reject) => {
      function finish(settle, value) {
        const restore = panel.contains(document.activeElement);
        active = undefined;
        listeners.abort();
        panel.hidden = true;
        choices.replaceChildren();
        release();
        onVisibility(false);
        if (restore && previous?.isConnected) previous.focus({ preventScroll: true });
        settle(value);
      }

      function abort() {
        finish(reject, signal.reason);
      }

      active = reason => finish(reject, reason);
      signal?.addEventListener('abort', abort, { once: true, ...options });
      const next = setup(value => finish(resolve, value), options);

      panel.addEventListener('keydown', event => {
        if (event.key === 'Tab') {
          if (next) {
            event.preventDefault();
            return;
          }
          const buttons = [...choices.children];
          const edge = event.shiftKey ? buttons[0] : buttons.at(-1);
          if (event.target === edge) {
            event.preventDefault();
            (event.shiftKey ? buttons.at(-1) : buttons[0]).focus();
          }
          return;
        }

        if (!next && event.code === 'Space') {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
        const isInteract = event.code === 'KeyE';
        const isActivation = event.key === 'Enter' || event.code === 'Space';
        const isAdvance = next && (isInteract || isActivation);
        if (!isAdvance && !(event.repeat && isActivation)) return;
        event.preventDefault();
        event.stopPropagation();
        if (isAdvance && !event.repeat) next();
      }, options);

      panel.hidden = false;
      onVisibility(true);
      focus();
    });
  }

  function cancel() {
    active?.(new DOMException('Dialogue cancelled', 'AbortError'));
  }

  return {
    focus() { if (active) focus(); },
    get active() { return Boolean(active); },
    cancel,
    say({ speaker, lines, voice, narration = false, lineVoice = speakLine }, signal) {
      if (!lines.length) return signal?.aborted ? Promise.reject(signal.reason) : Promise.resolve();
      return run(signal, (done, options) => {
        let index = 0;
        let frame;
        let text;
        let chirp;
        let speech;
        label.textContent = speaker || 'Dreamweek';
        advance.hidden = false;
        line.hidden = false;

        function stopChirp() {
          chirp?.stop(VOICE_RELEASE_SECONDS);
          chirp = undefined;
        }

        function stopSound() {
          stopChirp();
          speech?.stop(VOICE_RELEASE_SECONDS);
          speech = undefined;
        }

        function completeLine() {
          cancelAnimationFrame(frame);
          frame = undefined;
          stopSound();
          revealed.textContent = text;
          unrevealed.textContent = '';
        }

        function showLine() {
          text = lines[index];
          announcement.textContent = text;
          panel.scrollTop = 0;
          if (motion.matches || !text) {
            completeLine();
            return;
          }

          const graphemes = Array.from(segmenter.segment(text));
          speech = !narration && speaker != SPIRIT_LABEL && !voice && !document.hidden ? lineVoice?.(text, speaker) : undefined;
          const duration = speech ? speech.duration * 1000 : 0;
          const start = performance.now();
          let visibleCount = 0;
          let nextChirpAt = start;
          revealed.textContent = '';
          unrevealed.textContent = text;

          function reveal(now) {
            const elapsed = Math.max(0, now - start);
            const count = duration
              ? Math.min(graphemes.length, 1 + Math.floor(elapsed * graphemes.length / duration))
              : Math.floor(elapsed * GRAPHEMES_PER_SECOND / 1000);
            if (motion.matches || (duration ? elapsed >= duration : count >= graphemes.length)) {
              completeLine();
              return;
            }
            const end = graphemes[count]?.index ?? text.length;
            revealed.textContent = text.slice(0, end);
            unrevealed.textContent = text.slice(end);
            if (voice && !document.hidden && now >= nextChirpAt && count > visibleCount) {
              const spoken = graphemes.slice(visibleCount, count).find(part => VOICED_GRAPHEME.test(part.segment));
              if (spoken) {
                stopChirp();
                chirp = voice(spoken.segment);
                nextChirpAt = now + VOICE_INTERVAL_MS;
              }
            }
            visibleCount = count;
            frame = requestAnimationFrame(reveal);
          }

          frame = requestAnimationFrame(reveal);
        }

        function next() {
          if (frame !== undefined) {
            completeLine();
            return;
          }
          index += 1;
          if (index === lines.length) done();
          else showLine();
        }

        options.signal.addEventListener('abort', () => {
          cancelAnimationFrame(frame);
          stopSound();
          announcement.textContent = '';
        }, { once: true });
        showLine();
        advance.addEventListener('mousedown', event => event.preventDefault(), options);
        advance.addEventListener('click', () => {
          focus();
          next();
        }, options);
        return next;
      });
    },
    choose({ prompt, options: answers }, signal) {
      if (!answers.length) return Promise.reject(new RangeError('At least one choice is required'));
      return run(signal, (done, options) => {
        label.textContent = prompt;
        line.hidden = true;
        advance.hidden = true;
        for (const { id, label: text } of answers) {
          const button = choiceTemplate.content.firstElementChild.cloneNode(true);
          button.textContent = text;
          button.addEventListener('click', () => done(id), options);
          choices.append(button);
        }
      });
    },
  };
}
