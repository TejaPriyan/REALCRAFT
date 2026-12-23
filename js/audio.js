'use strict';

/* =========================================================================
   2. WEB AUDIO SYNTHESIZER
   ========================================================================= */
class SoundEngine {
  constructor() { this.ctx = null; this.noiseBuf = null; this.muted = false; this.musicEnabled = false; this.musicTimer = 1.2; this.musicStep = 0; }
  init() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        const p = this.ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch (_) {}
  }
  connectDest(node, pan = 0) {
    if (pan && typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(p); p.connect(this.ctx.destination);
    } else {
      node.connect(this.ctx.destination);
    }
  }
  spatialPan(wx, wz) {
    if (typeof player === 'undefined') return 0;
    const dx = wx - player.x, dz = wz - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.5) return 0;
    const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
    return Math.max(-0.9, Math.min(0.9, ((dx * rx + dz * rz) / dist) * Math.min(1, dist / 8)));
  }
  getNoiseBuffer() {
    if (!this.ctx) return null;
    const sr = this.ctx.sampleRate || 44100;
    if (!this.noiseBuf || this.noiseBuf.sampleRate !== sr) {
      const buf = this.ctx.createBuffer(1, sr, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < sr; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    return this.noiseBuf;
  }
  playNoise(duration, filterFreq, gainVal, type = 'lowpass', pitchDrop = 0.5, pan = 0) {
    if (this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const buf = this.getNoiseBuffer();
      if (!buf) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const loopNeeded = duration >= buf.duration - 0.02;
      src.loop = loopNeeded;
      const startOffset = loopNeeded ? 0 : Math.random() * Math.max(0, buf.duration - duration - 0.01);
      const filt = this.ctx.createBiquadFilter();
      filt.type = type;
      filt.frequency.setValueAtTime(filterFreq, now);
      filt.frequency.exponentialRampToValueAtTime(Math.max(40, filterFreq * pitchDrop), now + duration);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      src.connect(filt); filt.connect(gain); this.connectDest(gain, pan);
      src.start(now, startOffset, duration);
    } catch (_) {}
  }
  playTone(freq, endFreq, duration, type = 'triangle', gainVal = 0.14, pan = 0) {
    if (this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain); this.connectDest(gain, pan);
      osc.start(now); osc.stop(now + duration);
    } catch (_) {}
  }
  step(blockId) {
    const isStone = blockId === BLOCK.STONE || blockId === BLOCK.COBBLESTONE || blockId === BLOCK.BRICK;
    this.playNoise(0.06, isStone ? 1200 : 520, 0.05, 'bandpass', 0.6);
  }
  mineTick() { this.playNoise(0.05, 950, 0.07, 'bandpass', 0.4); }
  breakBlock(blockId) {
    if (blockId === BLOCK.GLASS) {
      this.playTone(1900, 700, 0.14, 'sine', 0.14);
      this.playNoise(0.14, 3400, 0.12, 'highpass', 0.5);
    } else {
      this.playNoise(0.14, 780, 0.16, 'lowpass', 0.3);
      this.playTone(160, 65, 0.11, 'triangle', 0.12);
    }
  }
  placeBlock() {
    this.playTone(230, 110, 0.08, 'sine', 0.14);
    this.playNoise(0.06, 600, 0.08, 'lowpass', 0.5);
  }
  door() { this.playTone(150, 210, 0.09, 'square', 0.08); }
  portal() { this.playTone(220, 660, 0.45, 'sine', 0.16); }
  jump() { this.playTone(170, 320, 0.12, 'sine', 0.08); }
  crit() { this.playTone(460, 980, 0.15, 'triangle', 0.16); }
  nitro() { this.playTone(140, 320, 0.18, 'sawtooth', 0.09); }
  bowShoot() {
    this.playTone(420, 180, 0.14, 'triangle', 0.16);
    this.playNoise(0.08, 2200, 0.08, 'highpass', 0.6);
  }
  craft() {
    this.playTone(520, 780, 0.1, 'triangle', 0.12);
    setTimeout(() => this.playTone(780, 1040, 0.14, 'triangle', 0.12), 70);
  }
  eat() {
    this.playNoise(0.09, 1100, 0.1, 'bandpass', 0.5);
    setTimeout(() => this.playNoise(0.09, 950, 0.1, 'bandpass', 0.5), 90);
  }
  hurt() {
    this.playTone(190, 70, 0.18, 'sawtooth', 0.18);
    this.playNoise(0.12, 500, 0.14, 'lowpass', 0.4);
  }
  explode(wx, wz) {
    const p = (typeof wx === 'number') ? this.spatialPan(wx, wz) : 0;
    this.playNoise(0.75, 340, 0.36, 'lowpass', 0.15, p);
    this.playTone(110, 28, 0.6, 'sawtooth', 0.24, p);
  }
  parry() {
    this.playTone(880, 1480, 0.16, 'triangle', 0.18);
    setTimeout(() => this.playTone(1320, 1760, 0.18, 'sine', 0.14), 55);
  }
  dash() {
    this.playNoise(0.14, 1600, 0.11, 'bandpass', 0.35);
    this.playTone(260, 520, 0.11, 'sine', 0.09);
  }
  laser(wx, wz) {
    const p = (typeof wx === 'number') ? this.spatialPan(wx, wz) : 0;
    this.playTone(980, 340, 0.15, 'sawtooth', 0.11, p);
  }
  reel() {
    this.playTone(480, 820, 0.11, 'triangle', 0.12);
  }
  ping() {
    this.playTone(740, 1108, 0.16, 'sine', 0.13);
  }
  hiss() { this.playNoise(0.35, 2800, 0.14, 'highpass', 0.9); }
  horn() { this.playTone(440, 435, 0.22, 'sawtooth', 0.12); this.playTone(554, 548, 0.22, 'sawtooth', 0.10); }
  grapple() {
    this.playTone(320, 920, 0.18, 'sawtooth', 0.12);
    this.playNoise(0.14, 1800, 0.09, 'bandpass', 0.7);
  }
  pickup() {
    this.playTone(640, 1180, 0.08, 'sine', 0.11);
  }
  splash() {
    this.playNoise(0.24, 920, 0.16, 'bandpass', 0.45);
    this.playTone(240, 110, 0.16, 'sine', 0.10);
  }
  thunder() {
    this.playNoise(1.4, 240, 0.38, 'lowpass', 0.25);
    this.playTone(95, 34, 0.9, 'sawtooth', 0.22);
  }
  bounce() {
    this.playTone(140, 440, 0.22, 'sine', 0.16);
  }
  piston() {
    this.playNoise(0.11, 820, 0.15, 'bandpass', 0.4);
    this.playTone(130, 85, 0.11, 'square', 0.10);
  }
  jetpack() {
    this.playNoise(0.09, 520, 0.07, 'lowpass', 0.7);
  }
  rocket() {
    this.playNoise(0.28, 1200, 0.18, 'bandpass', 0.35);
    this.playTone(260, 90, 0.24, 'sawtooth', 0.14);
  }
  trident() {
    this.playTone(680, 290, 0.22, 'triangle', 0.16);
    this.playNoise(0.12, 2600, 0.10, 'highpass', 0.5);
  }
  bark() {
    this.playTone(380, 220, 0.10, 'triangle', 0.14);
    setTimeout(() => this.playTone(440, 240, 0.11, 'triangle', 0.14), 110);
  }
  levelUp() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => setTimeout(() => this.playTone(n, n * 1.02, 0.18, 'triangle', 0.13), idx * 75));
  }
  achievement() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => setTimeout(() => this.playTone(n, n * 1.01, 0.16, 'sine', 0.12), idx * 65));
  }
  bubble() {
    this.playTone(280, 620, 0.08, 'sine', 0.09);
  }
  mysterySting() {
    this.playTone(72, 54, 1.35, 'sawtooth', 0.14);
    this.playTone(108, 102, 1.15, 'triangle', 0.12);
    setTimeout(() => this.playTone(622.25, 587.33, 0.65, 'sine', 0.10), 220);
    setTimeout(() => this.playTone(466.16, 440.0, 0.85, 'sine', 0.09), 520);
  }
  whisperBell() {
    this.playTone(311.13, 308, 1.1, 'sine', 0.10);
    this.playTone(622.25, 616, 0.9, 'triangle', 0.06);
  }
  wishingChime() {
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5];
    notes.forEach((n, idx) => setTimeout(() => this.playTone(n, n * 1.01, 0.24, 'sine', 0.11), idx * 70));
  }
  updateMusic(dt, dimension, isNight) {
    if (!this.musicEnabled || this.muted || !this.ctx) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = 3.2 + Math.random() * 2.3;
    const scale = dimension === 'nether'
      ? [130.81, 155.56, 174.61, 196.00, 233.08]
      : (dimension === 'sanctum'
        ? [196.00, 233.08, 261.63, 293.66, 311.13, 392.00, 466.16]
        : (isNight ? [220.00, 261.63, 293.66, 329.63, 392.00, 440.00] : [261.63, 293.66, 329.63, 392.00, 440.00, 523.25]));
    const f1 = scale[(this.musicStep * 3 + Math.floor(Math.random() * 3)) % scale.length];
    const f2 = scale[(this.musicStep + 2) % scale.length] * 1.5;
    this.musicStep++;
    try {
      const now = this.ctx.currentTime;
      [f1, f2].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(650, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(idx === 0 ? 0.055 : 0.025, now + 0.6);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.8);
        osc.connect(filt); filt.connect(gain); gain.connect(this.ctx.destination);
        osc.start(now); osc.stop(now + 4.0);
      });
    } catch (_) {}
  }
}
const sfx = new SoundEngine();
