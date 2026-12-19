/**
 * Sundial Wing — Zero-Asset Web Audio API Flight Synthesizer
 */

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function createFlightAudio() {
  let ctx = null;
  let masterGain = null;
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let windGain = null;
  let windFilter = null;
  let stallOsc = null;
  let stallGain = null;
  let thermalOsc = null;
  let thermalGain = null;
  let unlocked = false;
  let stallPulseTimer = 0;

  function createNoiseBuffer(audioCtx) {
    const sampleRate = audioCtx.sampleRate || 44100;
    const length = sampleRate * 2;
    const buffer = audioCtx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 2.5;
    }
    return buffer;
  }

  function unlock() {
    if (unlocked && ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return true;
    }

    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext || window.webkitAudioContext
        : null;
    if (!AudioCtx) return false;

    try {
      ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      masterGain = ctx.createGain();
      masterGain.gain.value = 0.28;
      masterGain.connect(ctx.destination);

      // Radial propeller engine drone (sawtooth + triangle sub-harmonic)
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 260;
      engineFilter.Q.value = 1.6;

      engineGain = ctx.createGain();
      engineGain.gain.value = 0.001;

      engineOsc1 = ctx.createOscillator();
      engineOsc1.type = 'sawtooth';
      engineOsc1.frequency.value = 54;

      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'triangle';
      engineOsc2.frequency.value = 27;

      engineOsc1.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(masterGain);

      engineOsc1.start();
      engineOsc2.start();

      // Slipstream / wind rush
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = createNoiseBuffer(ctx);
      noiseSrc.loop = true;

      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 420;
      windFilter.Q.value = 0.7;

      windGain = ctx.createGain();
      windGain.gain.value = 0.001;

      noiseSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(masterGain);
      noiseSrc.start();

      // Stall warning horn
      stallOsc = ctx.createOscillator();
      stallOsc.type = 'square';
      stallOsc.frequency.value = 880;
      stallGain = ctx.createGain();
      stallGain.gain.value = 0;
      stallOsc.connect(stallGain);
      stallGain.connect(masterGain);
      stallOsc.start();

      // Thermal variometer shimmer
      thermalOsc = ctx.createOscillator();
      thermalOsc.type = 'sine';
      thermalOsc.frequency.value = 520;
      thermalGain = ctx.createGain();
      thermalGain.gain.value = 0;
      thermalOsc.connect(thermalGain);
      thermalGain.connect(masterGain);
      thermalOsc.start();

      unlocked = true;
      return true;
    } catch {
      return false;
    }
  }

  function update(flightState, dt = 1 / 60) {
    if (!unlocked || !ctx || !flightState) return;
    if (ctx.state === 'suspended') return;

    const now = ctx.currentTime;
    if (flightState.crashed) {
      engineGain.gain.setTargetAtTime(0, now, 0.08);
      windGain.gain.setTargetAtTime(0, now, 0.08);
      stallGain.gain.setTargetAtTime(0, now, 0.04);
      thermalGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    const hasFuel = flightState.fuelPct > 0;
    const power = hasFuel ? (flightState.wep ? 1.18 : flightState.throttle) : 0.05;
    const baseFreq = 46 + power * 66;
    engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.08);
    engineOsc2.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.08);
    engineFilter.frequency.setTargetAtTime(190 + power * 420, now, 0.08);
    engineGain.gain.setTargetAtTime(hasFuel ? 0.14 + power * 0.14 : 0.03, now, 0.1);

    const speedRatio = clamp((flightState.speedKt || 0) / 190, 0, 1.2);
    const windFactor = clamp((flightState.windKt || 0) / 20, 0, 1);
    windFilter.frequency.setTargetAtTime(280 + speedRatio * 740, now, 0.1);
    windGain.gain.setTargetAtTime(
      flightState.onGround ? speedRatio * 0.08 : 0.04 + speedRatio * 0.18 + windFactor * 0.04,
      now,
      0.1
    );

    if ((flightState.stallWarn || flightState.stalled) && !flightState.onGround) {
      stallPulseTimer += dt;
      const pulseOn = Math.floor(stallPulseTimer * 6.5) % 2 === 0;
      stallGain.gain.setTargetAtTime(pulseOn ? 0.08 : 0.0, now, 0.015);
      stallOsc.frequency.setTargetAtTime(flightState.stalled ? 980 : 820, now, 0.02);
    } else {
      stallPulseTimer = 0;
      stallGain.gain.setTargetAtTime(0, now, 0.03);
    }

    if (flightState.inThermal && !flightState.onGround) {
      const climbMod = clamp((flightState.vsiFpm || 0) / 900, 0, 1);
      thermalOsc.frequency.setTargetAtTime(480 + climbMod * 260, now, 0.08);
      thermalGain.gain.setTargetAtTime(0.05, now, 0.08);
    } else {
      thermalGain.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  function playRingClear() {
    if (!unlocked || !ctx) return;
    const now = ctx.currentTime;
    const notes = [587.33, 880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      g.gain.setValueAtTime(0.001, now + idx * 0.055);
      g.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.055 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.34);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.36);
    });
  }

  function playSupplyDrop() {
    if (!unlocked || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.42);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.46);
  }

  function playGearOrFlap() {
    if (!unlocked || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.16);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  function playTouchdown() {
    if (!unlocked || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  return {
    unlock,
    update,
    playRingClear,
    playSupplyDrop,
    playGearOrFlap,
    playTouchdown
  };
}
