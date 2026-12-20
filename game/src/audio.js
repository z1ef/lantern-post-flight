// Procedural sound with WebAudio: engine hum tied to the throttle, a
// falling whistle for the pouch, a chime for a scored drop and a low
// rumble inside the storm. No audio files, everything synthesized.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let noiseGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return false;
    }
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();

    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.value = 300;
    noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noise.connect(noiseFilter).connect(noiseGain).connect(ctx.destination);
    noise.start();
    return true;
  }

  function tone(freqFrom, freqTo, seconds, type, volume) {
    if (!ensure() || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + seconds + 0.05);
  }

  return {
    start() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (noiseGain) noiseGain.gain.value = 0;
      return muted;
    },
    update(plane, stormInfo) {
      if (!ctx || muted) return;
      const running = !plane.grounded || plane.speed > 2;
      engineOsc.frequency.value = 55 + plane.throttle * 85 + plane.speed * 0.35;
      engineGain.gain.value = running ? 0.028 + plane.throttle * 0.05 : 0.012;
      noiseGain.gain.value = stormInfo.inside ? 0.11 : stormInfo.near * 0.035;
    },
    drop() {
      tone(1500, 320, 0.7, 'sine', 0.08);
    },
    scored(points) {
      tone(points >= 350 ? 880 : 660, points >= 350 ? 1320 : 990, 0.22, 'triangle', 0.1);
      if (points >= 500) tone(1174, 1760, 0.3, 'triangle', 0.08);
    },
    missed() {
      tone(220, 130, 0.35, 'triangle', 0.07);
    },
    crash() {
      tone(140, 40, 0.6, 'sawtooth', 0.14);
    },
    landed() {
      tone(523, 784, 0.3, 'triangle', 0.09);
    },
    warning() {
      tone(990, 990, 0.09, 'square', 0.035);
    },
  };
}
