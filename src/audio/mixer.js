import { Quaternion, Vector3 } from 'three';
import { createAssets } from '../runtime/assets.js';
import { createAudioFx } from './fx.js';
import { audioManifest } from './manifest.js';

const CATEGORIES = ['music', 'ambience', 'effects'];
const CROSSFADE = 0.8;
const RELEASE = 0.15;
const ATTACK = 0.005;
const PAUSE_FADE = 0.02;
const NO_VOICE = Object.freeze({ pause() {}, resume() {}, stop() {}, setPosition() {} });

function clamp(value) {
  return Math.max(0, Math.min(1, value));
}

function setVector(node, prefix, { x, y, z }, time) {
  node[`${prefix}X`].setValueAtTime(x, time);
  node[`${prefix}Y`].setValueAtTime(y, time);
  node[`${prefix}Z`].setValueAtTime(z, time);
}

function extendLoop(context, buffer, end, delay) {
  const frames = Math.round(end * buffer.sampleRate);
  const length = frames + Math.round(delay * buffer.sampleRate / 1000);
  const padded = context.createBuffer(buffer.numberOfChannels, length, buffer.sampleRate);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    padded.copyToChannel(buffer.getChannelData(channel).subarray(0, frames), channel);
  }
  return padded;
}

// Track scheduled ramps so an interrupted fade starts at the current level.
function createEnvelope(param, start, initial) {
  let points = [[start, initial]];
  param.setValueAtTime(initial, start);

  return {
    to(value, time) {
      points.push([time, value]);
      param.linearRampToValueAtTime(value, time);
    },
    hold(time) {
      let [at, value] = points[0];
      for (const [end, target] of points.slice(1)) {
        if (time < end) {
          value += (target - value) * Math.max(0, (time - at) / (end - at));
          break;
        }
        at = end;
        value = target;
      }
      param.cancelScheduledValues(time);
      param.setValueAtTime(value, time);
      points = [[time, value]];
    },
  };
}

export function createMixer({ assets = createAssets(), manifest = audioManifest } = {}) {
  const appOwner = Symbol('app audio');
  const worldOwners = new Map();
  const mixes = new Map();
  const voices = new Set();
  const warnings = new Set();
  const volumes = { master: 0.8, music: 0.65, ambience: 0.7, effects: 0.8 };
  const cameraPosition = new Vector3();
  const cameraForward = new Vector3();
  const cameraUp = new Vector3();
  const cameraRotation = new Quaternion();
  let context;
  let master;
  let disposed = false;
  let permitted = false;
  let current;
  let music;
  let musicTail;

  function getOwner(id) {
    if (!worldOwners.has(id)) {
      worldOwners.set(id, { id, cues: new Map(), leases: [], pending: null, profile: null, needsDecode: false });
    }
    return worldOwners.get(id);
  }

  function isRunning() {
    return !disposed && !document.hidden && context?.state === 'running';
  }

  // Keep outgoing voices on their own effects graph until their fades finish.
  function mixFor(owner) {
    if (!mixes.has(owner)) {
      const fx = owner.id === appOwner ? null : createAudioFx(context, master);
      fx?.configure(owner.fx);
      const categories = {};
      for (const name of CATEGORIES) {
        const gain = context.createGain();
        gain.gain.value = volumes[name];
        gain.connect(fx?.input ?? master);
        categories[name] = gain;
      }
      mixes.set(owner, { fx, categories });
    }
    return mixes.get(owner);
  }

  function releaseMix(owner) {
    const mix = mixes.get(owner);
    if (!mix || worldOwners.get(owner.id) === owner || [...voices].some(voice => voice.owner === owner)) return;
    for (const gain of Object.values(mix.categories)) gain.disconnect();
    mix.fx?.dispose();
    mixes.delete(owner);
  }

  async function resume() {
    if (!permitted || disposed || document.hidden) return false;
    try {
      await context.resume();
    } catch {
      return false;
    }
    if (!isRunning()) return false;
    if (current?.needsDecode && !current.pending) {
      const owner = current;
      void prepareFor(owner, owner.profile).then(() => {
        if (current === owner) syncProfile();
      }).catch(() => {});
    }
    syncProfile();
    return true;
  }

  async function unlock() {
    if (disposed) return false;
    try {
      if (!context) {
        context = new AudioContext();
        master = context.createGain();
        master.gain.value = volumes.master;
        master.connect(context.destination);
      }
      permitted = true;
      // Call resume synchronously from the Start gesture. A blocked context stays playable in silence.
      return await resume();
    } catch {
      return false;
    }
  }

  function onVisibility() {
    if (!context || disposed) return;
    if (document.hidden) {
      for (const voice of voices) if (!voice.loop) voice.finish();
      void context.suspend().catch(() => {});
    } else {
      void resume();
    }
  }

  document.addEventListener('visibilitychange', onVisibility);

  function warn(id, error) {
    if (warnings.has(id)) return;
    warnings.add(id);
    console.warn(`Audio cue "${id}" is unavailable`, error);
  }

  function bufferKey(file) {
    const base = new URL(import.meta.env.BASE_URL, document.baseURI);
    return new URL(file, base).href;
  }

  async function loadBuffer(url, signal) {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const bytes = await response.arrayBuffer();
    signal.throwIfAborted();
    const value = await context.decodeAudioData(bytes);
    return { value, dispose() {} };
  }

  async function loadCue(id, signal, leases, trail = []) {
    const cue = Object.hasOwn(manifest, id) ? manifest[id] : undefined;
    if (!cue || trail.includes(id)) {
      warn(id, 'Missing cue or circular fallback');
      return null;
    }
    if (cue.synth) return { cue };
    if (!context) return null;
    try {
      const url = bufferKey(cue.file);
      const load = loadSignal => loadBuffer(url, loadSignal);
      const lease = await assets.acquire(url, load, signal);
      if (signal.aborted) {
        lease.release();
        signal.throwIfAborted();
      }
      leases.push(lease);
      return { cue, buffer: lease.value, url, load };
    } catch (error) {
      signal.throwIfAborted();
      warn(id, error);
      return cue.fallback ? loadCue(cue.fallback, signal, leases, [...trail, id]) : null;
    }
  }

  function cueIds(profile) {
    return new Set([profile.music, ...(profile.ambience ?? []), ...(profile.cues ?? [])].filter(Boolean));
  }

  async function prepareFor(owner, profile, signal) {
    if (disposed) return;
    signal?.throwIfAborted();
    owner.pending?.abort();
    const pending = new AbortController();
    owner.pending = pending;
    const loading = signal ? AbortSignal.any([signal, pending.signal]) : pending.signal;
    const leases = [];
    const hadContext = Boolean(context);
    try {
      const entries = await Promise.all([...cueIds(profile)].map(async id => [
        id, await loadCue(id, loading, leases),
      ]));
      loading.throwIfAborted();
      const previous = owner.leases;
      owner.leases = leases;
      owner.cues = new Map(entries);
      owner.needsDecode = !hadContext;
      for (const lease of previous) lease.release();
      return new Set(entries.filter(([, resolved]) => resolved).map(([id]) => id));
    } catch (error) {
      // Abort other cue loads before releasing this batch; there may be shared claims.
      pending.abort();
      for (const lease of leases) lease.release();
      throw error;
    } finally {
      if (owner.pending === pending) owner.pending = null;
    }
  }

  function resolveCue(owner, id) {
    if (owner.cues.has(id)) return owner.cues.get(id);
    const cue = Object.hasOwn(manifest, id) ? manifest[id] : undefined;
    if (!cue) warn(id, 'Unknown cue');
    return cue?.synth ? { cue } : null;
  }

  function playFor(owner, id, options = {}, fadeIn = ATTACK, profileLoop = false) {
    if (!isRunning()) return NO_VOICE;
    return playResolved(owner, id, resolveCue(owner, id), options, fadeIn, profileLoop);
  }

  function playResolved(owner, id, resolved, options = {}, fadeIn = ATTACK, profileLoop = false) {
    if (!resolved || !CATEGORIES.includes(resolved.cue.category)) return NO_VOICE;
    const { cue, buffer, url, load } = resolved;
    const { position, loop = cue.loop ?? false, gain = 1, delay = 0 } = options;
    const gap = loop && Number.isFinite(delay) ? Math.max(0, delay) : 0;
    const now = context.currentTime;
    const source = buffer ? context.createBufferSource() : context.createOscillator();
    const voiceGain = context.createGain();
    const panner = position ? context.createPanner() : null;
    const filter = cue.synth?.filterHz ? context.createBiquadFilter() : null;
    const nodes = [source, filter, voiceGain, panner].filter(Boolean);
    let gateSource;
    let bufferLease;
    let finished = false;
    let stopping = false;
    let pauseAt;
    const speed = buffer ? source.playbackRate : source.frequency;
    const normalSpeed = buffer ? 1 : cue.synth.hz;

    if (buffer) {
      source.loop = loop;
      const start = cue.loopStart ?? 0;
      const end = cue.loopEnd ?? buffer.duration;
      if (loop && start >= 0 && start < end && end <= buffer.duration) {
        source.loopStart = start;
        source.loopEnd = end;
      }
      source.buffer = gap ? extendLoop(context, buffer, source.loopEnd || buffer.duration, gap) : buffer;
      if (gap) source.loopEnd = source.buffer.duration;
      // Keep the canonical asset resident until this particular source has ended.
      if (url) {
        void assets.acquire(url, load).then(lease => {
          if (finished) lease.release();
          else bufferLease = lease;
        }).catch(() => {});
      }
    } else {
      source.type = cue.synth.type ?? 'sine';
      source.frequency.value = cue.synth.hz;
      if (filter) filter.frequency.value = cue.synth.filterHz;
      if (gap) {
        const frames = Math.max(1, Math.round((cue.synth.duration ?? 0.3) * context.sampleRate));
        const gate = context.createGain();
        gate.gain.value = 0;
        gateSource = context.createBufferSource();
        gateSource.buffer = context.createBuffer(1, frames + Math.round(gap * context.sampleRate / 1000), context.sampleRate);
        const samples = gateSource.buffer.getChannelData(0);
        const fadeFrames = Math.max(1, Math.round(ATTACK * context.sampleRate));
        for (let i = 0; i < frames; i++) {
          samples[i] = Math.min(1, i / fadeFrames, (frames - i) / fadeFrames);
        }
        gateSource.loop = true;
        gateSource.connect(gate.gain);
        nodes.splice(1, 0, gate);
      }
    }

    if (panner) {
      panner.distanceModel = 'inverse';
      panner.refDistance = 2;
      panner.rolloffFactor = 0.7;
      setVector(panner, 'position', position, now);
    }

    let bus = mixFor(owner).categories[cue.category];
    nodes.forEach((node, index) => node.connect(nodes[index + 1] ?? bus));

    const envelope = createEnvelope(voiceGain.gain, now, 0);
    const fileVolume = buffer ? cue.volume : undefined;
    const levelFor = multiplier => Number.isFinite(fileVolume)
      ? Math.max(0, fileVolume * multiplier)
      : clamp((cue.gain ?? 1) * multiplier);
    let level = levelFor(gain);
    const duration = loop ? Infinity : buffer?.duration ?? cue.synth.duration ?? 0.3;
    const attackEnd = now + Math.min(fadeIn, duration / 2);
    envelope.to(level, attackEnd);
    if (!loop) {
      const end = now + duration;
      const releaseAt = Math.max(attackEnd, end - Math.min(RELEASE, duration / 2));
      if (releaseAt > attackEnd) envelope.to(level, releaseAt);
      envelope.to(0, end);
    }

    function finish() {
      if (finished) return;
      finished = true;
      source.onended = null;
      try { source.stop(); } catch { /* An unstarted source has no scheduled playback. */ }
      if (gateSource) {
        try { gateSource.stop(); } catch { /* An unstarted gate has no scheduled playback. */ }
        gateSource.disconnect();
      }
      for (const node of nodes) node.disconnect();
      bufferLease?.release();
      voices.delete(voice);
      releaseMix(voice.owner);
      if (music === voice) music = null;
      if (musicTail === voice) musicTail = null;
    }

    const voice = {
      id, owner, loop, profileLoop, finish,
      setMusicGain(multiplier) {
        const nextLevel = levelFor(multiplier);
        if (nextLevel === level) return;
        level = nextLevel;
        const time = context.currentTime;
        envelope.hold(time);
        envelope.to(level, time + CROSSFADE);
      },
      moveTo(nextOwner) {
        if (voice.owner === nextOwner) return;
        const output = nodes.at(-1);
        output.disconnect(bus);
        bus = mixFor(nextOwner).categories[cue.category];
        output.connect(bus);
        const previous = voice.owner;
        voice.owner = nextOwner;
        releaseMix(previous);
      },
      get stopping() { return stopping; },
      pause() {
        if (!loop || finished || stopping || pauseAt !== undefined) return;
        const time = context.currentTime;
        pauseAt = time + PAUSE_FADE;
        envelope.hold(time);
        envelope.to(0, pauseAt);
        // Freeze the buffer playhead or oscillator phase once the voice is silent.
        speed.setValueAtTime(0, pauseAt);
        gateSource?.playbackRate.setValueAtTime(0, pauseAt);
      },
      resume() {
        if (pauseAt === undefined || finished || stopping) return;
        const time = context.currentTime;
        pauseAt = undefined;
        speed.cancelScheduledValues(time);
        speed.setValueAtTime(normalSpeed, time);
        gateSource?.playbackRate.cancelScheduledValues(time);
        gateSource?.playbackRate.setValueAtTime(1, time);
        envelope.hold(time);
        envelope.to(level, time + PAUSE_FADE);
      },
      stop(seconds = RELEASE) {
        if (finished || stopping) return;
        stopping = true;
        const time = context.currentTime;
        if (pauseAt !== undefined && time >= pauseAt) {
          finish();
          return;
        }
        const end = time + Math.max(ATTACK, seconds);
        envelope.hold(time);
        envelope.to(0, end);
        source.stop(end);
      },
      setPosition(value) {
        if (panner && !finished) setVector(panner, 'position', value, context.currentTime);
      },
    };

    source.onended = finish;
    voices.add(voice);
    try {
      source.start(now);
      gateSource?.start(now);
      if (!loop && !buffer) source.stop(now + duration);
    } catch (error) {
      finish();
      warn(id, error);
      return NO_VOICE;
    }
    return voice;
  }

  function retireMusic() {
    if (!music) return;
    musicTail?.finish();
    musicTail = music;
    music = null;
    musicTail.stop(CROSSFADE);
  }

  function syncProfile() {
    if (!isRunning() || !current) return;
    const { profile } = current;
    const musicGain = Number.isFinite(profile.musicGain) ? Math.max(0, profile.musicGain) : 1;
    if (music && music.id !== profile.music) retireMusic();
    if (profile.music && !music) {
      const voice = playFor(current, profile.music, { loop: true, gain: musicGain }, CROSSFADE);
      if (voice !== NO_VOICE) music = voice;
    }
    music?.moveTo(current);
    music?.setMusicGain(musicGain);
    for (const id of new Set(profile.ambience ?? [])) {
      if (![...voices].some(voice => voice.owner === current && voice.id === id && voice.profileLoop && !voice.stopping)) {
        const position = profile.ambiencePositions?.[id]?.(cameraPosition);
        playFor(current, id, { loop: true, position }, RELEASE, true);
      }
    }
  }

  function leave(id, { crossfade = true } = {}) {
    const owner = worldOwners.get(id);
    if (!owner) return;
    if (current === owner) current = null;
    worldOwners.delete(id);
    owner.pending?.abort();
    for (const lease of owner.leases) lease.release();
    owner.leases = [];
    owner.cues.clear();
    for (const voice of voices) {
      if (voice.owner !== owner) continue;
      if (voice === music) {
        if (!crossfade) retireMusic();
      } else {
        voice.stop();
      }
    }
    releaseMix(owner);
  }

  function enter(id, profile) {
    if (disposed) return;
    if (current && current.id !== id) leave(current.id);
    current = getOwner(id);
    current.profile = profile;
    current.fx = profile.fx ?? null;
    mixes.get(current)?.fx?.configure(current.fx);
    const ambient = new Set(profile.ambience ?? []);
    for (const voice of voices) {
      if (voice !== music && voice.owner === current && voice.profileLoop && !ambient.has(voice.id)) voice.stop();
    }
    syncProfile();
  }

  function scope(id) {
    // A retired scope stays retired, even if an old callback runs after travel.
    const owner = disposed ? null : getOwner(id);
    function activeOwner() {
      return !disposed && worldOwners.get(id) === owner ? owner : null;
    }
    return {
      isReady() {
        const active = activeOwner();
        return Boolean(active && !active.pending && !active.needsDecode && isRunning());
      },
      prepare(profile, signal) {
        const active = activeOwner();
        return active ? prepareFor(active, profile, signal) : Promise.resolve();
      },
      enter(profile) {
        if (activeOwner()) enter(id, profile);
      },
      setFx(settings) {
        const active = activeOwner();
        if (!active || active !== current) return;
        active.fx = settings;
        mixes.get(active)?.fx?.configure(settings);
      },
      play(cue, options) {
        const active = activeOwner();
        if (!active) return NO_VOICE;
        const voice = playFor(active, cue, options);
        return voice === NO_VOICE ? voice : {
          pause: voice.pause,
          resume: voice.resume,
          stop: voice.stop,
          setPosition: voice.setPosition,
        };
      },
    };
  }

  return {
    ...scope(appOwner),
    scope,
    unlock,
    playSamples(samples, sampleRate, { gain = 1 } = {}) {
      if (!isRunning() || !samples.length) return;
      const buffer = context.createBuffer(1, samples.length, sampleRate);
      buffer.copyToChannel(samples, 0);
      const prepared = { cue: { category: 'effects', volume: gain }, buffer };
      const voice = playResolved(getOwner(appOwner), 'dialogue', prepared);
      if (voice !== NO_VOICE) return { duration: buffer.duration, stop: voice.stop };
    },
    get state() { return context?.state ?? 'locked'; },
    get voiceCount() { return voices.size; },
    setVolume(name, value) {
      if (!Object.hasOwn(volumes, name) || !Number.isFinite(value)) return;
      volumes[name] = clamp(value);
      if (!context || disposed) return;
      const now = context.currentTime;
      const targets = name === 'master'
        ? [master]
        : [...mixes.values()].map(mix => mix.categories[name]);
      for (const { gain } of targets) {
        if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
        else {
          const currentLevel = gain.value;
          gain.cancelScheduledValues(now);
          gain.setValueAtTime(currentLevel, now);
        }
        gain.linearRampToValueAtTime(volumes[name], now + 0.03);
      }
    },
    updateListener(camera) {
      if (!isRunning()) return;
      camera.getWorldPosition(cameraPosition);
      camera.getWorldDirection(cameraForward);
      camera.getWorldQuaternion(cameraRotation);
      cameraUp.set(0, 1, 0).applyQuaternion(cameraRotation);
      const now = context.currentTime;
      setVector(context.listener, 'position', cameraPosition, now);
      setVector(context.listener, 'forward', cameraForward, now);
      setVector(context.listener, 'up', cameraUp, now);
      const positions = current?.profile?.ambiencePositions;
      if (positions) {
        for (const voice of voices) {
          const locate = positions[voice.id];
          if (voice.owner === current && voice.profileLoop && !voice.stopping && locate) {
            voice.setPosition(locate(cameraPosition));
          }
        }
      }
    },
    leave,
    ensureProfile(id) {
      const owner = worldOwners.get(id);
      if (owner && !owner.profile) enter(id, {});
    },
    fadeMusic: retireMusic,
    dispose() {
      if (disposed) return;
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      for (const id of worldOwners.keys()) leave(id);
      for (const voice of voices) voice.finish();
      if (context) {
        master.disconnect();
        void context.close().catch(() => {});
      }
    },
  };
}
