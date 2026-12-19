// Every sound is synthesised live: a radial engine that follows the throttle,
// slipstream that follows the airspeed, ring chimes that climb a pentatonic
// ladder, and a soft marimba-ish theme for the title. No audio files at all.
let ctx = null, master, engine, engineGain, prop, windGain, muted = false, themeTimer = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.85; master.connect(ctx.destination);
  // radial engine: two detuned saws through a lowpass, amplitude-chopped by the prop
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 2;
  engineGain = ctx.createGain(); engineGain.gain.value = 0;
  engine = ctx.createOscillator(); engine.type = 'sawtooth'; engine.frequency.value = 62;
  const sub = ctx.createOscillator(); sub.type = 'square'; sub.frequency.value = 31;
  const subG = ctx.createGain(); subG.gain.value = 0.6;
  prop = ctx.createOscillator(); prop.type = 'sine'; prop.frequency.value = 24;
  const propG = ctx.createGain(); propG.gain.value = 0.35;
  prop.connect(propG); propG.connect(engineGain.gain);
  engine.connect(lp); sub.connect(subG); subG.connect(lp); lp.connect(engineGain); engineGain.connect(master);
  engine.start(); sub.start(); prop.start();
  engine._sub = sub; engine._lp = lp;
  // slipstream: filtered noise
  const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; d[i] = last * 3.2; }
  const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
  windGain = ctx.createGain(); windGain.gain.value = 0;
  noise.connect(bp); bp.connect(windGain); windGain.connect(master); noise.start();
  windGain._bp = bp;
}

export function flightAudio(throttle, speed, flying) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const rpm = 46 + throttle * 58 + speed * 0.06;
  engine.frequency.setTargetAtTime(rpm, t, 0.08);
  engine._sub.frequency.setTargetAtTime(rpm / 2, t, 0.08);
  engine._lp.frequency.setTargetAtTime(300 + throttle * 700, t, 0.1);
  prop.frequency.setTargetAtTime(14 + throttle * 26, t, 0.08);
  engineGain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.075 : 0, t, 0.12);
  windGain.gain.setTargetAtTime(flying ? Math.min(0.16, Math.max(0, (speed - 55) / 900)) : 0, t, 0.15);
  windGain._bp.frequency.setTargetAtTime(450 + speed * 5, t, 0.2);
}

function tone(freq, at, dur, gain = 0.16, type = 'sine') {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g); g.connect(master); o.start(at); o.stop(at + dur + 0.05);
}
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7, 1318.5, 1568, 1760];
export function ringChime(step, perfect) {
  if (!ctx) return; const t = ctx.currentTime, f = SCALE[Math.min(step, SCALE.length - 1)];
  tone(f, t, 1.1, 0.2); tone(f * 2, t, 0.7, 0.07); tone(f * 1.5, t + 0.07, 0.9, 0.1);
  if (perfect) { tone(f * 2.5, t + 0.13, 1.2, 0.09); tone(f * 3, t + 0.2, 1.3, 0.06); }
}
export function dropWhistle() {
  if (!ctx) return; const t = ctx.currentTime;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(1400, t); o.frequency.exponentialRampToValueAtTime(420, t + 0.9);
  g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + 1);
}
export function thud(hard = 1) {
  if (!ctx) return; const t = ctx.currentTime;
  tone(64, t, 0.5, 0.3 * hard, 'sine'); tone(43, t, 0.7, 0.24 * hard, 'triangle');
}
export function fanfare(win = true) {
  if (!ctx) return; const t = ctx.currentTime;
  const notes = win ? [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5] : [392, 349.23, 311.13, 261.63];
  notes.forEach((f, i) => { tone(f, t + i * 0.16, 1.4, 0.16, 'triangle'); tone(f / 2, t + i * 0.16, 1.4, 0.08, 'sine'); });
}
export function uiClick() { if (ctx) tone(880, ctx.currentTime, 0.25, 0.08, 'triangle'); }
export function stallHorn(on) {
  if (!ctx || !on) return;
  tone(1174.7, ctx.currentTime, 0.16, 0.045, 'square');
}
// A lazy harbour theme: pentatonic plucks over a warm pad, generated note by note.
export function startTheme() {
  if (!ctx || themeTimer) return;
  const chords = [[261.63, 329.63, 392], [220, 261.63, 329.63], [174.61, 220, 261.63], [196, 246.94, 392]];
  let bar = 0;
  const playBar = () => {
    if (!ctx) return; const t = ctx.currentTime + 0.05, ch = chords[bar % 4]; bar++;
    ch.forEach(f => tone(f, t, 4.2, 0.035, 'triangle'));
    tone(ch[0] / 2, t, 4.2, 0.07, 'sine');
    const mel = [0, 2, 4, 3, 2, 4, 5, 4];
    mel.forEach((s, i) => { if (Math.random() > 0.18) tone(SCALE[s + (bar % 2)] , t + i * 0.5, 1.6, 0.055, 'sine'); });
  };
  playBar(); themeTimer = setInterval(playBar, 4000);
}
export function stopTheme() { if (themeTimer) { clearInterval(themeTimer); themeTimer = null; } }
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.85;
  return muted;
}
