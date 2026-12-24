// Synthesised sound, no audio files: a soft pentatonic pluck melody over
// filtered-noise wind and water, plus little chimes for parcels, motes and
// shrines. Starts on the first user gesture, as browsers require.
export class ValeAudio {
  constructor() { this.ctx = null; this.muted = false; this.nextNote = 0; this.noteIdx = 0; }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // Wind/water: looped noise through a slow-breathing lowpass.
    const len = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = last * 0.98 + (Math.random() * 2 - 1) * 0.02; data[i] = last * 3.2; }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'lowpass'; this.windFilter.frequency.value = 420;
    this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0.16;
    noise.connect(this.windFilter).connect(this.windGain).connect(this.master);
    noise.start();
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = this.ctx.createGain(); lfoGain.gain.value = 180;
    lfo.connect(lfoGain).connect(this.windFilter.frequency);
    lfo.start();
    this.nextNote = this.ctx.currentTime + 0.6;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  /** Weather and speed colour the wind bed. */
  ambience(rain, speed01) {
    if (!this.ctx) return;
    this.windGain.gain.setTargetAtTime(0.13 + rain * 0.22 + speed01 * 0.1, this.ctx.currentTime, 0.4);
    this.windFilter.frequency.setTargetAtTime(380 + rain * 700 + speed01 * 500, this.ctx.currentTime, 0.4);
  }

  pluck(freq, when, gain = 0.16, decay = 1.6) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle'; osc.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, when + decay);
    osc.connect(g).connect(this.master);
    osc.start(when); osc.stop(when + decay + 0.1);
  }

  /** Sparse wandering melody; call every frame, it schedules ahead. */
  music(night) {
    if (!this.ctx || this.muted) return;
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33];
    const pattern = [0, 2, 4, 3, 5, 4, 2, 1, 0, 2, 3, 2, 4, 6, 5, 4];
    while (this.nextNote < this.ctx.currentTime + 0.4) {
      const idx = pattern[this.noteIdx % pattern.length];
      this.pluck(scale[idx] * (night > 0.5 ? 0.5 : 1), this.nextNote, 0.11, 2.2);
      if (this.noteIdx % 4 === 0) this.pluck(scale[idx] / 2, this.nextNote, 0.07, 3);
      this.noteIdx += 1;
      this.nextNote += 0.62 + (this.noteIdx % 3) * 0.21;
    }
  }

  chime(kind) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (kind === 'pickup') { this.pluck(523.25, now, 0.18); this.pluck(659.25, now + 0.09, 0.18); }
    else if (kind === 'deliver') [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.pluck(f, now + i * 0.11, 0.2, 2.4));
    else if (kind === 'mote') this.pluck(1318.5, now, 0.12, 0.9);
    else if (kind === 'shrine') [392, 523.25, 659.25].forEach((f, i) => this.pluck(f, now + i * 0.16, 0.18, 3));
    else if (kind === 'board') { this.pluck(196, now, 0.16, 0.7); this.pluck(294, now + 0.12, 0.14, 0.9); }
    else if (kind === 'finale') [261.63, 392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.pluck(f, now + i * 0.18, 0.22, 3.4));
  }
}
