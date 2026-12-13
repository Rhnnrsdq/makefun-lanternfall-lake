// Small WebAudio synth. Created on the first user gesture; M toggles mute.

export function createAudio() {
  let ac = null, master = null, amb = null, muted = false, birdT = 3;
  const A = {
    get muted() { return muted; },
    ensure() {
      if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      ac = new Ctx();
      master = ac.createGain();
      master.gain.value = muted ? 0 : 0.55;
      master.connect(ac.destination);
      startAmbient();
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.55, ac.currentTime, 0.05);
      return muted;
    },
  };

  const now = () => ac.currentTime;
  function noiseBuffer(sec) {
    const b = ac.createBuffer(1, Math.floor(ac.sampleRate * sec), ac.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function tone(type, f0, f1, dur, vol, delay = 0) {
    if (!ac) return;
    const t = now() + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, 0.008, vol, dur);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol, type, f0, f1, q = 1, delay = 0) {
    if (!ac) return;
    const t = now() + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuffer(dur + 0.05);
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, 0.01, vol, dur);
    s.connect(f).connect(g).connect(master);
    s.start(t); s.stop(t + dur + 0.05);
  }
  function startAmbient() {
    // soft lapping water: looping filtered noise with slow LFO
    const s = ac.createBufferSource();
    s.buffer = noiseBuffer(3); s.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520;
    const g = ac.createGain(); g.gain.value = 0.035;
    const lfo = ac.createOscillator(), lg = ac.createGain();
    lfo.frequency.value = 0.18; lg.gain.value = 0.02;
    lfo.connect(lg).connect(g.gain);
    s.connect(f).connect(g).connect(master);
    s.start(); lfo.start();
    amb = g;
  }
  function bird() {
    const base = 2200 + Math.random() * 1600;
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) tone('sine', base, base * (1.25 + Math.random() * 0.3), 0.09, 0.025, i * 0.13);
  }

  Object.assign(A, {
    cast() { noise(0.35, 0.18, 'bandpass', 600, 2400, 2); tone('sine', 900, 1500, 0.25, 0.03); },
    splash(size = 1) { noise(0.3 + 0.2 * size, 0.22 * Math.min(1.6, size), 'lowpass', 2400, 300, 0.7); tone('sine', 300, 120, 0.15, 0.06); },
    plip() { tone('sine', 1300, 620, 0.09, 0.09); noise(0.05, 0.03, 'highpass', 3000, 2000); },
    bite() { tone('square', 880, 880, 0.08, 0.06); tone('square', 1175, 1175, 0.12, 0.06, 0.09); this.splash(1.2); },
    hook() { tone('sawtooth', 220, 440, 0.12, 0.05); },
    click(rate = 1) { tone('square', 2400 + rate * 400, 1800, 0.018, 0.025); },
    creak() { tone('sawtooth', 140 + Math.random() * 30, 95, 0.22, 0.035); noise(0.2, 0.025, 'bandpass', 900, 500, 6); },
    snap() { noise(0.12, 0.3, 'highpass', 3000, 6000); tone('triangle', 1600, 180, 0.25, 0.08); },
    miss() { tone('triangle', 420, 260, 0.22, 0.06); },
    catchTune(rare) {
      const notes = rare ? [523, 659, 784, 1047, 1319] : [523, 659, 784, 1047];
      notes.forEach((f, i) => tone('triangle', f, f, 0.22, 0.07, i * 0.09));
    },
    coin() { tone('square', 1568, 1568, 0.06, 0.04); tone('square', 2093, 2093, 0.16, 0.04, 0.06); },
    ui() { tone('sine', 660, 760, 0.05, 0.04); },
    deny() { tone('square', 200, 160, 0.12, 0.04); },
    dayEnd() { [392, 330, 262, 196].forEach((f, i) => tone('sine', f, f, 0.6, 0.06, i * 0.22)); },
    /** Per-frame: occasional birdsong (more at dawn/dusk), water ambience level. */
    tick(dt, t) {
      if (!ac || muted) return;
      birdT -= dt;
      if (birdT <= 0) { bird(); birdT = (t < 0.25 || t > 0.75 ? 3 : 7) + Math.random() * 6; }
      if (amb) amb.gain.value = 0.03 + 0.015 * Math.sin(ac.currentTime * 0.3);
    },
  });
  return A;
}
