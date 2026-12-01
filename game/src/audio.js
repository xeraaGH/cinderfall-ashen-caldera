// Sound from nothing but the Web Audio API: wind, lava crackle, a pickup
// blip, a craft chime, a wolf's growl. No audio files, no network. Everything
// is guarded: a browser that refuses audio simply plays silent.
let context = null;
let windGain = null;
let muted = false;

function ensure() {
  if (context) return context;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    context = new AudioContext();
    const length = context.sampleRate * 2;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = context.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    windGain = context.createGain();
    windGain.gain.value = 0.0;
    noise.connect(filter).connect(windGain).connect(context.destination);
    noise.start();
  } catch {
    context = null;
  }
  return context;
}

export function unlockAudio() {
  const audio = ensure();
  if (audio && audio.state === 'suspended') audio.resume().catch(() => {});
}

export function setMuted(value) {
  muted = value;
  if (windGain) windGain.gain.value = 0;
}

export function isMuted() {
  return muted;
}

/** Wind follows the storm: a whisper by day, a howl in the ash. */
export function setWind(storm, night) {
  if (!context || muted || !windGain) return;
  const target = muted ? 0 : (night ? 0.035 : 0.012) + storm * 0.06;
  windGain.gain.setTargetAtTime(target, context.currentTime, 0.4);
}

function blip(frequency, duration, type = 'sine', volume = 0.08) {
  if (!context || muted) return;
  try {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + duration);
  } catch {
    // Silence is always an acceptable fallback.
  }
}

export function playPickup() {
  blip(660, 0.12, 'sine', 0.07);
  setTimeout(() => blip(880, 0.1, 'sine', 0.05), 60);
}

export function playCraft() {
  blip(523, 0.15, 'triangle', 0.08);
  setTimeout(() => blip(784, 0.2, 'triangle', 0.07), 90);
}

export function playSwing() {
  blip(180, 0.09, 'sawtooth', 0.04);
}

export function playHurt() {
  blip(140, 0.25, 'sawtooth', 0.09);
}

export function playGrowl() {
  blip(70, 0.5, 'sawtooth', 0.06);
}

export function playBeacon() {
  blip(392, 0.4, 'triangle', 0.09);
  setTimeout(() => blip(523, 0.5, 'triangle', 0.08), 150);
  setTimeout(() => blip(659, 0.7, 'triangle', 0.08), 300);
}
