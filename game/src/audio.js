// Sound, synthesized live with WebAudio: an engine hum that follows the
// car's speed, a skid hiss, and short beeps for the lights, laps and the
// finish. No audio files, nothing fetched. Audio starts on the first
// user gesture, as browsers require; M toggles mute.

export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    engineOsc1: null,
    engineOsc2: null,
    engineGain: null,
    skidGain: null,
    muted: false,
    started: false,
  };
  return audio;
}

/** Build the graph on the first gesture (or the first call after one). */
export function ensureAudio(audio) {
  if (audio.started) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    audio.ctx = ctx;
    audio.master = ctx.createGain();
    audio.master.gain.value = audio.muted ? 0 : 0.5;
    audio.master.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass.
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    audio.engineGain = ctx.createGain();
    audio.engineGain.gain.value = 0;
    audio.engineOsc1 = ctx.createOscillator();
    audio.engineOsc1.type = 'sawtooth';
    audio.engineOsc1.frequency.value = 70;
    audio.engineOsc2 = ctx.createOscillator();
    audio.engineOsc2.type = 'square';
    audio.engineOsc2.frequency.value = 105;
    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.4;
    audio.engineOsc1.connect(filter);
    audio.engineOsc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    filter.connect(audio.engineGain);
    audio.engineGain.connect(audio.master);
    audio.engineOsc1.start();
    audio.engineOsc2.start();
    // Skid: looped noise through a bandpass.
    const len = ctx.sampleRate * 1;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1100;
    band.Q.value = 0.8;
    audio.skidGain = ctx.createGain();
    audio.skidGain.gain.value = 0;
    noise.connect(band);
    band.connect(audio.skidGain);
    audio.skidGain.connect(audio.master);
    noise.start();
    audio.started = true;
  } catch {
    // No audio on this machine: the game plays silent.
    audio.started = false;
  }
}

/** Engine and skid levels from the player's car, every frame. */
export function updateAudio(audio, speed, topSpeed, throttle, drifting, offTrack) {
  if (!audio.started || !audio.ctx) return;
  const ratio = Math.min(1, Math.abs(speed) / topSpeed);
  const t = audio.ctx.currentTime;
  const freq = 62 + ratio * 210 + throttle * 18;
  audio.engineOsc1.frequency.setTargetAtTime(freq, t, 0.05);
  audio.engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, t, 0.05);
  const engineLevel = 0.05 + ratio * 0.075 + (throttle > 0 ? 0.02 : 0);
  audio.engineGain.gain.setTargetAtTime(audio.muted ? 0 : engineLevel, t, 0.08);
  const skidLevel = drifting && Math.abs(speed) > 200 ? 0.11 : offTrack && Math.abs(speed) > 150 ? 0.05 : 0;
  audio.skidGain.gain.setTargetAtTime(audio.muted ? 0 : skidLevel, t, 0.06);
}

/** One short beep: `freq` Hz for `seconds`, at `level` volume. */
export function beep(audio, freq, seconds, level) {
  if (!audio.started || !audio.ctx || audio.muted) return;
  try {
    const ctx = audio.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level || 0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start();
    osc.stop(ctx.currentTime + seconds + 0.02);
  } catch {
    // A beep that cannot play is not worth stopping the game over.
  }
}

/** Mute or unmute everything. */
export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.master && audio.ctx) {
    audio.master.gain.setTargetAtTime(muted ? 0 : 0.5, audio.ctx.currentTime, 0.02);
  }
}
