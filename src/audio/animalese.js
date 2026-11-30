import { Animalese, SAMPLE_RATE, SAMPLES_PER_LETTER } from '../../vendors/animalese/animalese.js';
import { GRAPHEMES_PER_SECOND } from '../shared/dialogue-timing.js';
import lettersUrl from '../../vendors/animalese/animalese.wav?url';

const PITCH = 1.8;
const GAIN = 1.35;
const SHORTEN_WORDS = true;
const CLIP_START = Math.round(0.009 * SAMPLE_RATE);
const FADE_SAMPLES = Math.round(0.0015 * SAMPLE_RATE);
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function createAnimaleseVoice(mixer) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let synth;
  let loading;

  async function load() {
    const response = await fetch(lettersUrl, { signal });
    if (!response.ok) throw new Error(`Animalese sample returned HTTP ${response.status}`);
    const letters = new Uint8Array(await response.arrayBuffer());
    signal.throwIfAborted();
    if (letters.length < 44 + 26 * Math.floor(0.15 * SAMPLE_RATE)) {
      throw new Error('Animalese letter sample is incomplete');
    }
    synth = new Animalese(letters);
  }

  return {
    prepare() {
      loading ??= load().catch(error => {
        loading = undefined;
        throw error;
      });
      return loading;
    },
    speak(text, speaker) {
      if (speaker === 'Spirit') return;
      if (!synth || signal.aborted || mixer.state !== 'running') return;
      // Keep the display length before normalizing text for the English voice bank.
      const script = Array.from(graphemes.segment(text), ({ segment }) => {
        const letter = segment.normalize('NFD').replace(/\p{M}/gu, '');
        return /^[a-z]$/i.test(letter) ? letter : ' ';
      }).join('');
      if (!script.trim()) return;

      const pcm = synth.synthesize(script, SHORTEN_WORDS, PITCH);
      const letterCount = pcm.length / SAMPLES_PER_LETTER;
      const revealSamples = Math.round(script.length * SAMPLE_RATE / GRAPHEMES_PER_SECOND);
      const slot = Math.min(Math.floor(revealSamples / letterCount), SAMPLES_PER_LETTER);
      const offset = Math.min(CLIP_START, SAMPLES_PER_LETTER - slot);
      const samples = new Float32Array(revealSamples);
      for (let letter = 0; letter < letterCount; letter++) {
        if (!SHORTEN_WORDS && script[letter] === ' ') continue;
        for (let i = 0; i < slot; i++) {
          // Taper short slices to avoid clicks where adjacent sounds meet.
          const fade = Math.min(1, i / FADE_SAMPLES, (slot - 1 - i) / FADE_SAMPLES);
          samples[letter * slot + i] = (pcm[letter * SAMPLES_PER_LETTER + offset + i] - 128) / 128 * fade;
        }
      }
      return mixer.playSamples(samples, SAMPLE_RATE, { gain: GAIN });
    },
    dispose() {
      lifetime.abort();
      synth = undefined;
    },
  };
}
