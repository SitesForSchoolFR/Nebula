import * as THREE from 'three';

export function makeImpulseResponse(audioCtx, duration, decay) {
  const length = Math.floor(audioCtx.sampleRate * duration);
  const impulse = audioCtx.createBuffer(2, length, audioCtx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.roomReverb = null;
    this.corridorReverb = null;
    this.sharedReverb = null;
    this.padReverb = null;

    this.initialized = false;
    this.defaultMasterGain = 0.8;
    this.wrongCount = 0;

    this.padStarted = false;
    this.padNodes = null;
    this.handoffVoiceAdded = false;

    this.activeRumble = null;
    this.activeDissonantHum = null;

    this.silenceTimeout = null;
    this.isSilenced = false;
    this.storedGainBeforeSilence = 0.8;

    this._tmpForward = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3();
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.defaultMasterGain;
    this.masterGain.connect(this.ctx.destination);

    // Procedural reverb impulse responses
    const smallRoomIR = makeImpulseResponse(this.ctx, 2.5, 2.5);
    const corridorIR = makeImpulseResponse(this.ctx, 4.0, 1.8);

    this.roomReverb = this.ctx.createConvolver();
    this.roomReverb.buffer = smallRoomIR;
    this.roomReverb.connect(this.masterGain);

    this.corridorReverb = this.ctx.createConvolver();
    this.corridorReverb.buffer = corridorIR;
    this.corridorReverb.connect(this.masterGain);

    this.sharedReverb = this.roomReverb;

    this.padReverb = this.ctx.createConvolver();
    this.padReverb.buffer = corridorIR;
    this.padReverb.connect(this.masterGain);

    this.initialized = true;
    this.startAmbientPad();
  }

  setReverbEnvironment(env) {
    if (!this.initialized) return;
    this.sharedReverb = env === 'corridor' ? this.corridorReverb : this.roomReverb;
  }

  updateListener(camera) {
    if (!this.initialized || !camera) return;
    const listener = this.ctx.listener;
    const pos = camera.position;

    if (listener.positionX) {
      listener.positionX.value = pos.x;
      listener.positionY.value = pos.y;
      listener.positionZ.value = pos.z;
    } else if (listener.setPosition) {
      listener.setPosition(pos.x, pos.y, pos.z);
    }

    this._tmpForward.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
    this._tmpUp.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();

    if (listener.forwardX) {
      listener.forwardX.value = this._tmpForward.x;
      listener.forwardY.value = this._tmpForward.y;
      listener.forwardZ.value = this._tmpForward.z;
      listener.upX.value = this._tmpUp.x;
      listener.upY.value = this._tmpUp.y;
      listener.upZ.value = this._tmpUp.z;
    } else if (listener.setOrientation) {
      listener.setOrientation(
        this._tmpForward.x,
        this._tmpForward.y,
        this._tmpForward.z,
        this._tmpUp.x,
        this._tmpUp.y,
        this._tmpUp.z
      );
    }
  }

  _createPanner(position3D) {
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 1;
    panner.rolloffFactor = 2;
    panner.maxDistance = 40;
    const p = position3D || { x: 0, y: 1.6, z: -2 };
    panner.positionX.value = p.x;
    panner.positionY.value = p.y;
    panner.positionZ.value = p.z;
    return panner;
  }

  _createNoiseBuffer(durationSeconds) {
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * durationSeconds));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  startAmbientPad() {
    if (!this.initialized || this.padStarted) return;
    this.padStarted = true;

    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(110, now);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(165, now);

    const filter1 = this.ctx.createBiquadFilter();
    filter1.type = 'lowpass';
    filter1.frequency.setValueAtTime(800, now);

    const filter2 = this.ctx.createBiquadFilter();
    filter2.type = 'lowpass';
    filter2.frequency.setValueAtTime(800, now);

    const padSumGain = this.ctx.createGain();
    padSumGain.gain.setValueAtTime(0.04, now);

    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.07, now);

    const lfoGain = this.ctx.createGain();
    lfoGain.gain.setValueAtTime(200, now);

    lfo.connect(lfoGain);
    lfoGain.connect(filter1.frequency);
    lfoGain.connect(filter2.frequency);

    osc1.connect(filter1);
    osc2.connect(filter2);
    filter1.connect(padSumGain);
    filter2.connect(padSumGain);
    padSumGain.connect(this.padReverb);

    osc1.start(now);
    osc2.start(now);
    lfo.start(now);

    this.padNodes = { osc1, osc2, filter1, filter2, padSumGain, lfo, lfoGain };
  }

  enableHandoffDissonance() {
    if (!this.initialized || !this.padStarted || this.handoffVoiceAdded) return;
    this.handoffVoiceAdded = true;

    const now = this.ctx.currentTime;
    const osc3 = this.ctx.createOscillator();
    osc3.type = 'sawtooth';
    osc3.frequency.setValueAtTime(166.7, now);

    const filter3 = this.ctx.createBiquadFilter();
    filter3.type = 'lowpass';
    filter3.frequency.setValueAtTime(800, now);
    this.padNodes.lfoGain.connect(filter3.frequency);

    const voiceGain = this.ctx.createGain();
    voiceGain.gain.setValueAtTime(0.0001, now);
    voiceGain.gain.linearRampToValueAtTime(0.03, now + 45);

    osc3.connect(filter3);
    filter3.connect(voiceGain);
    voiceGain.connect(this.padReverb);

    osc3.start(now);
    this.padNodes.osc3 = osc3;
  }

  rumble() {
    if (!this.initialized) return { stop() {} };
    if (this.activeRumble) return this.activeRumble;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(28, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(60, now);
    filter.Q.setValueAtTime(1, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.25, now);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);

    // +-0.5 Hz around 28 Hz corresponds to roughly +-30.9 cents
    let stopped = false;
    const scheduleModulation = () => {
      if (stopped || !this.ctx) return;
      const t = this.ctx.currentTime;
      const curve = new Float32Array(32);
      for (let i = 0; i < curve.length; i++) {
        const hzDelta = (Math.random() * 2 - 1) * 0.5;
        curve[i] = 1200 * Math.log2((28 + hzDelta) / 28);
      }
      try {
        osc.detune.setValueCurveAtTime(curve, t, 30);
      } catch (_) {
        // Fallback if overlapping curve scheduling occurs
      }
    };

    scheduleModulation();
    const modTimer = setInterval(scheduleModulation, 30000);

    const control = {
      stop: () => {
        if (stopped) return;
        stopped = true;
        clearInterval(modTimer);
        try {
          const t = this.ctx.currentTime;
          gain.gain.setValueAtTime(gain.gain.value, t);
          gain.gain.linearRampToValueAtTime(0, t + 0.08);
          osc.stop(t + 0.1);
        } catch (_) {}
        if (this.activeRumble === control) {
          this.activeRumble = null;
        }
      }
    };

    this.activeRumble = control;
    return control;
  }

  stopRumble() {
    if (this.activeRumble) {
      this.activeRumble.stop();
      this.activeRumble = null;
    }
  }

  whisper(position3D) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._createNoiseBuffer(1.0);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.Q.setValueAtTime(8, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.35);
    gain.gain.linearRampToValueAtTime(0, now + 1.0);

    const panner = this._createPanner(position3D);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(this.sharedReverb);

    src.start(now);
    src.stop(now + 1.05);
  }

  creak(position3D) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(70, now);
    osc.detune.setValueAtTime(-30, now);
    osc.detune.linearRampToValueAtTime(50, now + 0.6);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(400, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.08);
    gain.gain.linearRampToValueAtTime(0, now + 0.6);

    const panner = this._createPanner(position3D);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(this.sharedReverb);

    osc.start(now);
    osc.stop(now + 0.65);
  }

  footstep(position3D, peakGain = 0.3) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._createNoiseBuffer(0.055);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(800, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.012);
    gain.gain.linearRampToValueAtTime(0, now + 0.05);

    const panner = this._createPanner(position3D);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(this.sharedReverb);
    panner.connect(this.masterGain);

    src.start(now);
    src.stop(now + 0.06);
  }

  chimeCorrect() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(880, now);
    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.1, now);
    g1.gain.linearRampToValueAtTime(0, now + 0.2);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1320, now);
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.08, now);
    g2.gain.linearRampToValueAtTime(0, now + 0.2);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(this.masterGain);
    g2.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.22);
    osc2.stop(now + 0.22);
  }

  chimeWrong() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const tailSeconds = 0.4 + this.wrongCount * 0.1;
    this.wrongCount += 1;

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(880, now);
    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.1, now);
    g1.gain.linearRampToValueAtTime(0, now + 0.2);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1318, now);
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.08, now);
    g2.gain.linearRampToValueAtTime(0, now + 0.2);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(this.masterGain);
    g2.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.22);
    osc2.stop(now + 0.22);

    // Filtered noise tail growing by 100ms per call
    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = this._createNoiseBuffer(tailSeconds);
    const noiseFilter = this.ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(920, now);
    noiseFilter.Q.setValueAtTime(3.0, now);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.06, now);
    noiseGain.gain.linearRampToValueAtTime(0, now + tailSeconds);

    noiseSrc.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.masterGain);

    noiseSrc.start(now);
    noiseSrc.stop(now + tailSeconds + 0.02);
  }

  dissonantHum() {
    if (!this.initialized) return { stop() {} };
    if (this.activeDissonantHum) return this.activeDissonantHum;

    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(60, now);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(61.7, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(400, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);

    let stopped = false;
    const control = {
      stop: () => {
        if (stopped) return;
        stopped = true;
        try {
          const t = this.ctx.currentTime;
          gain.gain.setValueAtTime(gain.gain.value, t);
          gain.gain.linearRampToValueAtTime(0, t + 0.08);
          osc1.stop(t + 0.1);
          osc2.stop(t + 0.1);
        } catch (_) {}
        if (this.activeDissonantHum === control) {
          this.activeDissonantHum = null;
        }
      }
    };

    this.activeDissonantHum = control;
    return control;
  }

  stopDissonantHum() {
    if (this.activeDissonantHum) {
      this.activeDissonantHum.stop();
      this.activeDissonantHum = null;
    }
  }

  silenceCut(duration = 1500) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;

    if (!this.isSilenced) {
      this.storedGainBeforeSilence = this.masterGain.gain.value || this.defaultMasterGain;
      this.isSilenced = true;
    }
    if (this.silenceTimeout) {
      clearTimeout(this.silenceTimeout);
      this.silenceTimeout = null;
    }

    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(0, now + 0.01);

    this.silenceTimeout = setTimeout(() => {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(t);
      this.masterGain.gain.setValueAtTime(0, t);
      this.masterGain.gain.linearRampToValueAtTime(this.storedGainBeforeSilence, t + 0.02);
      this.isSilenced = false;
      this.silenceTimeout = null;
    }, duration);
  }

  uiClick() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1200, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.linearRampToValueAtTime(0, now + 0.02);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.025);
  }

  uiType() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(800 + Math.random() * 200, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.02, now);
    gain.gain.linearRampToValueAtTime(0, now + 0.008);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.012);
  }
}
