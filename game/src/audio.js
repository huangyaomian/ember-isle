// Ember Isle — all sound is synthesized with the Web Audio API. No audio
// files, no network: every chop, growl and birdsong note is built from
// oscillators and filtered noise at run time.

/** Create the audio engine. Call unlock() from a user gesture first. */
export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    muted: false,
    musicTimer: null,
    musicStep: 0,
  };
  return audio;
}

/** Build the audio context after a click or keypress. Safe to call twice. */
export function unlockAudio(audio) {
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return;
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio.ctx = new Ctx();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = 0.5;
    audio.master.connect(audio.ctx.destination);
    startMusic(audio);
  } catch {
    audio.ctx = null;
  }
}

/** Silence or restore everything. */
export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.5;
  return audio.muted;
}

function tone(audio, freq, dur, type, vol, slideTo) {
  if (!audio.ctx || audio.muted) return;
  const t = audio.ctx.currentTime;
  const osc = audio.ctx.createOscillator();
  const gain = audio.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(audio, dur, vol, filterFreq, type) {
  if (!audio.ctx || audio.muted) return;
  const t = audio.ctx.currentTime;
  const len = Math.max(1, Math.floor(audio.ctx.sampleRate * dur));
  const buffer = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  const src = audio.ctx.createBufferSource();
  src.buffer = buffer;
  const filter = audio.ctx.createBiquadFilter();
  filter.type = type || 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = audio.ctx.createGain();
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(audio.master);
  src.start(t);
  src.stop(t + dur);
}

/** Named sound effects, each a one-liner the game calls by event. */
export const sfx = {
  chop(audio) { noiseBurst(audio, 0.09, 0.5, 900); tone(audio, 140, 0.08, 'triangle', 0.35, 70); },
  mine(audio) { tone(audio, 620, 0.07, 'square', 0.16, 320); noiseBurst(audio, 0.06, 0.35, 2400, 'highpass'); },
  pickup(audio) { tone(audio, 660, 0.09, 'sine', 0.3, 990); },
  craft(audio) { tone(audio, 523, 0.12, 'sine', 0.3); setTimeout(() => tone(audio, 784, 0.16, 'sine', 0.3), 90); },
  build(audio) { noiseBurst(audio, 0.18, 0.45, 500); tone(audio, 180, 0.15, 'triangle', 0.3, 90); },
  hurt(audio) { tone(audio, 220, 0.18, 'sawtooth', 0.3, 90); },
  wolfDie(audio) { tone(audio, 300, 0.3, 'sawtooth', 0.22, 60); },
  growl(audio) { tone(audio, 85, 0.5, 'sawtooth', 0.22, 55); noiseBurst(audio, 0.4, 0.12, 300); },
  eat(audio) { tone(audio, 440, 0.08, 'sine', 0.25, 330); setTimeout(() => tone(audio, 520, 0.08, 'sine', 0.25), 110); },
  drink(audio) { tone(audio, 500, 0.1, 'sine', 0.22, 760); },
  fire(audio) { noiseBurst(audio, 0.5, 0.18, 1200, 'bandpass'); },
  win(audio) { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(audio, f, 0.35, 'sine', 0.3), i * 140)); },
  lose(audio) { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(audio, f, 0.4, 'triangle', 0.28), i * 170)); },
  click(audio) { tone(audio, 800, 0.05, 'sine', 0.18); },
};

// A slow pentatonic drift: day is major and bright, night minor and low.
// One quiet note every 1.4 seconds, from a small seeded-free walk.
const DAY_NOTES = [262, 294, 330, 392, 440, 523, 587];
const NIGHT_NOTES = [220, 262, 294, 330, 392, 440];

function startMusic(audio) {
  if (!audio.ctx || audio.musicTimer) return;
  audio.musicTimer = setInterval(() => {
    if (audio.muted || !audio.ctx) return;
    const night = audio.isNight === true;
    const scale = night ? NIGHT_NOTES : DAY_NOTES;
    audio.musicStep = (audio.musicStep + (Math.random() < 0.7 ? 1 : 2)) % scale.length;
    const freq = scale[audio.musicStep];
    tone(audio, freq, 1.6, 'sine', night ? 0.05 : 0.07);
    if (Math.random() < 0.25) tone(audio, freq * 2, 1.2, 'sine', 0.025);
  }, 1400);
}
