const FADE_TIME = 0.12;

function bounded(value, fallback, min, max) {
  return Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
}

function normalize(settings, sampleRate) {
  const { lowpass, reverb, delay } = settings ?? {};
  const reverbMix = bounded(reverb?.mix, 0.3, 0, 1);
  const delayMix = bounded(delay?.mix, 0.2, 0, 1);

  return {
    lowpass: lowpass?.frequency > 0 && Number.isFinite(lowpass.frequency) ? {
      frequency: bounded(lowpass.frequency, 1000, 10, sampleRate / 2),
      q: bounded(lowpass.q, -3, -24, 12),
    } : null,
    reverb: reverb && reverbMix > 0 ? {
      duration: bounded(reverb.duration, 1.5, 0.05, 5),
      decay: bounded(reverb.decay, 3, 1, 8),
      mix: reverbMix,
    } : null,
    delay: delay && delayMix > 0 ? {
      time: bounded(delay.time, 0.2, 0.01, 2),
      feedback: bounded(delay.feedback, 0, 0, 0.75),
      mix: delayMix,
    } : null,
  };
}

function createImpulse(context, { duration, decay }) {
  const length = Math.round(context.sampleRate * duration);
  const impulse = context.createBuffer(2, length, context.sampleRate);
  // Seed the noise so identical settings produce the same stereo tail.
  let seed = 3271;
  for (let channel = 0; channel < impulse.numberOfChannels; channel++) {
    const samples = impulse.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      samples[i] = (seed / 0x80000000 - 1) * (1 - i / length) ** decay;
    }
  }
  return impulse;
}

function createBranch(context, settings, level) {
  const input = context.createGain();
  const output = context.createGain();
  output.gain.value = level;
  const nodes = [input, output];
  const { lowpass, reverb, delay } = settings;
  let signal = input;

  if (lowpass) {
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass.frequency;
    filter.Q.value = lowpass.q;
    nodes.push(filter);
    signal = input.connect(filter);
  }

  function mix(source, level) {
    const gain = context.createGain();
    gain.gain.value = level;
    nodes.push(gain);
    source.connect(gain).connect(output);
  }

  const wet = (reverb?.mix ?? 0) + (delay?.mix ?? 0);
  const divisor = Math.max(1, wet);
  if (wet < 1) mix(signal, 1 - wet);

  if (reverb) {
    const convolver = context.createConvolver();
    convolver.buffer = createImpulse(context, reverb);
    nodes.push(convolver);
    mix(signal.connect(convolver), reverb.mix / divisor);
  }

  if (delay) {
    const echo = context.createDelay(2);
    echo.delayTime.value = delay.time;
    nodes.push(echo);
    mix(signal.connect(echo), delay.mix / divisor);
    if (delay.feedback > 0) {
      const feedback = context.createGain();
      feedback.gain.value = delay.feedback;
      nodes.push(feedback);
      echo.connect(feedback).connect(echo);
    }
  }

  return { input, output, nodes };
}

export function createAudioFx(context, destination) {
  const input = context.createGain();
  const branches = new Set();
  let key;
  let active;

  function disconnect(branch) {
    input.disconnect(branch.input);
    if (branch.clock) branch.clock.onended = null;
    for (const node of branch.nodes) node.disconnect();
    branches.delete(branch);
  }

  function configure(settings) {
    const options = normalize(settings, context.sampleRate);
    const nextKey = JSON.stringify(options);
    if (nextKey === key) return;

    const fade = active && context.state === 'running';
    const next = createBranch(context, options, fade ? 0 : 1);
    input.connect(next.input);
    next.output.connect(destination);
    branches.add(next);

    if (fade) {
      const previous = active;
      const now = context.currentTime;
      const end = now + FADE_TIME;
      const gain = previous.output.gain;
      if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
      else {
        const level = gain.value;
        gain.cancelScheduledValues(now);
        gain.setValueAtTime(level, now);
      }
      gain.linearRampToValueAtTime(0, end);
      next.output.gain.setValueAtTime(0, now);
      next.output.gain.linearRampToValueAtTime(1, end);

      // Retire the old graph when the fade ends on the audio clock.
      const clock = context.createConstantSource();
      clock.offset.value = 0;
      clock.connect(previous.output);
      clock.onended = () => disconnect(previous);
      clock.start(now);
      clock.stop(end);
      previous.clock = clock;
      previous.nodes.push(clock);
    } else if (active) {
      for (const branch of branches) if (branch !== next) disconnect(branch);
    }

    active = next;
    key = nextKey;
  }

  configure(null);
  return {
    input,
    configure,
    dispose() {
      for (const branch of branches) disconnect(branch);
    },
  };
}
