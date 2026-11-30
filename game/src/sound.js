// The game's voice: every sound is synthesised with the Web Audio API at the moment it plays, so
// there are no audio files and no network requests. A dig is a filtered noise thud, a flip is a
// rising whoosh, a shard is a small bell, and the end screens have their own little tunes.
let context = null;
let master = null;
let noiseBuffer = null;
let muted = false;

/** How loud the mix sits under everything else the browser may be playing. */
const LEVEL = 0.22;

/** One second of noise, shared by every thud and whoosh, is enough for the longest of them. */
const NOISE_SECONDS = 0.6;

function ensure() {
  if (muted) return null;
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
    master = context.createGain();
    master.gain.value = LEVEL;
    master.connect(context.destination);
    const frames = Math.floor(context.sampleRate * NOISE_SECONDS);
    noiseBuffer = context.createBuffer(1, frames, context.sampleRate);
    const channel = noiseBuffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) channel[i] = Math.random() * 2 - 1;
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

export function unlockAudio() {
  muted = false;
  ensure();
}

export function toggleMute() {
  muted = !muted;
  // Ramp, never jump: a step in gain clicks on the tail of whatever is playing.
  if (master && context) master.gain.setTargetAtTime(muted ? 0 : LEVEL, context.currentTime, 0.02);
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(frequency, duration, type, gain, slideTo, delay = 0) {
  if (!ensure()) return;
  const start = context.currentTime + delay;
  const osc = context.createOscillator();
  const amp = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + duration);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(amp).connect(master);
  osc.start(start);
  osc.stop(start + duration + 0.03);
}

function noise(duration, gain, frequency, type = 'lowpass', delay = 0, sweepTo = 0) {
  if (!ensure()) return;
  const start = context.currentTime + delay;
  const source = context.createBufferSource();
  source.buffer = noiseBuffer;
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(frequency, start);
  if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, start + duration);
  const amp = context.createGain();
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter).connect(amp).connect(master);
  source.start(start);
  source.stop(start + duration + 0.03);
}

const SOUNDS = {
  dig() {
    noise(0.13, 0.5, 900, 'lowpass', 0, 260);
    tone(150, 0.1, 'square', 0.1, 80);
  },
  place() {
    tone(210, 0.1, 'triangle', 0.28, 150);
    noise(0.06, 0.2, 1600, 'lowpass');
  },
  jump() {
    tone(280, 0.12, 'sine', 0.16, 430);
  },
  flip() {
    tone(170, 0.42, 'sine', 0.3, 760);
    tone(255, 0.42, 'triangle', 0.14, 1140);
    noise(0.4, 0.3, 300, 'bandpass', 0, 2600);
  },
  unflip() {
    tone(700, 0.35, 'sine', 0.24, 150);
    noise(0.32, 0.24, 2200, 'bandpass', 0, 280);
  },
  shard() {
    tone(880, 0.5, 'sine', 0.24, 1180);
    tone(1320, 0.45, 'sine', 0.14, 0, 0.06);
    tone(1760, 0.4, 'sine', 0.09, 0, 0.12);
  },
  deny() {
    tone(180, 0.14, 'square', 0.12, 120);
  },
  won() {
    [523, 659, 784, 1046].forEach((note, i) => tone(note, 0.5, 'triangle', 0.2, 0, i * 0.13));
  },
  lost() {
    tone(300, 0.9, 'sawtooth', 0.18, 60);
    noise(0.7, 0.22, 600, 'lowpass', 0, 90);
  },
  click() {
    tone(720, 0.06, 'triangle', 0.1, 900);
  },
};

export function play(name) {
  const sound = SOUNDS[name];
  if (sound) sound();
}
