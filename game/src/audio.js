// Synthesized sound, no audio files. A low engine bed follows the thrust,
// scans ping, discoveries chime, and low fuel nags with a soft alarm.
export function makeAudio() {
  let ctx = null;
  let master = null;
  let engineGain = null;
  let muted = false;
  let alarmAt = 0;

  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    // Engine: filtered noise plus a low oscillator, gain follows thrust.
    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    noise.connect(filter).connect(engineGain).connect(master);
    noise.start();
    return true;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    gain.gain.setValueAtTime(vol || 0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain).connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  return {
    start() { if (ensure() && ctx.state === 'suspended') ctx.resume(); },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    get muted() { return muted; },
    setThrust(level, boosting) {
      if (!engineGain) return;
      const target = muted ? 0 : level * (boosting ? 0.32 : 0.2);
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
    },
    scanPing() { tone(880, 0.35, 'sine', 0.18, 1320); },
    blip() { tone(1560, 0.09, 'sine', 0.12); },
    discovery() { tone(660, 0.16, 'triangle', 0.22); setTimeout(() => tone(990, 0.24, 'triangle', 0.2), 90); },
    fragment() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.22), i * 85)); },
    click() { tone(440, 0.05, 'square', 0.06); },
    hurt() { tone(140, 0.18, 'sawtooth', 0.16, 70); },
    upgrade() { tone(392, 0.14, 'triangle', 0.2); setTimeout(() => tone(587, 0.2, 'triangle', 0.2), 80); },
    win() { [392, 523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.22), i * 120)); },
    lose() { tone(220, 0.7, 'triangle', 0.22, 110); },
    alarmTick(now) {
      if (!ctx || muted || now < alarmAt) return;
      alarmAt = now + 1.6;
      tone(1175, 0.12, 'sine', 0.1);
      setTimeout(() => tone(1175, 0.12, 'sine', 0.1), 180);
    },
  };
}
