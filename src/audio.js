/** Original music-box piece and wind, synthesised with Web Audio. Silent until the visitor asks for it. */
import { CUE, START, danceAt } from "./director.js";
const STEP = 0.25, hz = (n) => 440 * 2 ** ((n - 69) / 12); // one step is an eighth note at 120 bpm
const CHORDS = [[62, 66, 69], [59, 62, 66], [55, 59, 62], [57, 61, 64]], BASS = [38, 35, 31, 33];
// original eight-bar tune, one row per bar, 0 rests
const TUNE = [[74, 0, 78, 81, 0, 78, 81, 0], [83, 0, 81, 78, 0, 74, 78, 0], [79, 0, 83, 86, 0, 83, 81, 79], [81, 0, 85, 88, 0, 85, 81, 0], [90, 0, 88, 86, 0, 81, 86, 0], [83, 86, 0, 83, 81, 0, 78, 0], [79, 0, 78, 79, 83, 0, 86, 83], [85, 0, 81, 85, 88, 0, 0, 0]];
export class Score {
  async toggle(clock) {
    if (!this.ctx) this.#build();
    this.on = !this.on; await this.ctx.resume(); const t = this.ctx.currentTime; this.master.gain.cancelScheduledValues(t); this.master.gain.setTargetAtTime(this.on ? 0.5 : 0.0001, t, 0.25); if (this.on) this.sync(clock); else this.pause(); return this.on;
  }
  /** Same score rendered offline to 16-bit stereo WAV (base64), for the video. */
  static async wav(seconds, laughAt) {
    const s = new Score(), rate = 48000; s.#build(new OfflineAudioContext(2, seconds * rate, rate)); s.on = true; s.master.gain.value = 0.5; s.sync(START, seconds); clearInterval(s.timer); s.chuckle(laughAt - START);
    const buf = await s.ctx.startRendering(), n = buf.length, v = new DataView(new ArrayBuffer(44 + n * 4)), str = (o, x) => [...x].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    str(0, "RIFF"); v.setUint32(4, 36 + n * 4, true); str(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * 4, true);
    for (let ch = 0; ch < 2; ch++) buf.getChannelData(ch).forEach((x, i) => v.setInt16(44 + i * 4 + ch * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
    const b = new Uint8Array(v.buffer); let out = ""; for (let i = 0; i < b.length; i += 32768) out += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(out);
  }
  #build(ctx = new AudioContext()) {
    const c = (this.ctx = ctx); this.master = c.createGain(); this.master.gain.value = 0.0001; const comp = c.createDynamicsCompressor(); this.master.connect(comp).connect(c.destination);
    const len = c.sampleRate * 2.6, ir = c.createBuffer(2, len, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const wet = c.createGain(); wet.gain.value = 0.2; this.verb.connect(wet).connect(this.master);
    const nb = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = nb; const wind = c.createBufferSource(); wind.buffer = nb; wind.loop = true; const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 420; f.Q.value = 0.8; const g = c.createGain(); g.gain.value = 0.035; const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.09; lg.gain.value = 180; lfo.connect(lg).connect(f.frequency); wind.connect(f).connect(g).connect(this.master); wind.start(); lfo.start();
  }
  #pluck(n, when, vol) { const c = this.ctx; for (const [k, a, d] of [[1, 1, 1.9], [2.01, 0.32, 1.0], [5.4, 0.13, 0.35]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = hz(n) * k; g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(vol * a, when + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, when + d); o.connect(g); g.connect(this.bus); o.start(when); o.stop(when + d + 0.05); } }
  /** Drum hits: a falling sine for the kick, shaped noise for sleigh bells, claps and needle clicks. */
  #kick(when) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(130, when); o.frequency.exponentialRampToValueAtTime(44, when + 0.12); g.gain.setValueAtTime(0.55, when); g.gain.exponentialRampToValueAtTime(0.0001, when + 0.26); o.connect(g).connect(this.bus); o.start(when); o.stop(when + 0.3); }
  #hiss(when, freq, vol, len, attack = 0.002) { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = 1.4; g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(vol, when + attack); g.gain.exponentialRampToValueAtTime(0.0001, when + len); s.connect(f).connect(g).connect(this.bus); s.start(when, (when * 7.3) % 3); s.stop(when + len + 0.02); }
  /** Everything that sounds on one eighth note. Follows the cue sheet: music box, needles, build, then the band. */
  #tick(i, when) {
    const t = i * STEP, k = (((i - CUE.drop / STEP) % 64) + 64) % 64, bar = k >> 3, n = k & 7, chord = CHORDS[bar % 4], D = danceAt(t);
    if (t < 0) { // prologue: keys, a hum of searching, a sad two-note error, then the string creaks
      if ((t >= -4.25 && t < -3.25) || (t >= -1.75 && t < -1.25)) for (const d of [0, 0.08, 0.16]) this.#hiss(when + d, 3300 + 500 * Math.sin(i * 5 + d * 40), 0.16, 0.03);
      if (t >= -3 && t < -2) this.#pluck(86, when, 0.05);
      if (t === -1.75) this.#pluck(57, when, 0.24); if (t === -1.25) this.#pluck(51, when, 0.26);
      return;
    }
    if (t === 0) { this.#hiss(when, 2400, 0.4, 0.07); this.#pluck(45, when, 0.2); } // snap
    if (t < CUE.drop) {
      if (t < CUE.unravel || t >= CUE.wake) { if (n % 2 === 0) this.#pluck(chord[(n / 2) % 3] + 12, when, 0.13); }
      else { this.#pluck(chord[[0, 1, 2, 1, 0, 2, 1, 2][n]] + 12 + (t > 6 ? 12 * (n % 2) : 0), when, 0.1); this.#hiss(when, 5200, 0.07, 0.04); if (n % 4 === 0) this.#pluck(BASS[bar % 4] + 12, when, 0.14); }
      if (t === CUE.drop - 2) this.#hiss(when, 1800, 0.16, 2.0, 1.85); if (t >= CUE.drop - 1) this.#hiss(when, 1500, 0.1 + (t - CUE.drop + 1) * 0.12, 0.09);
      return;
    }
    const m = TUNE[bar][n]; if (m) { this.#pluck(m, when, D > 0.3 ? 0.17 : 0.11); if (D > 0.3 && n % 2 === 0) this.#pluck(m - 12, when, 0.07); }
    if (n % 2 === 0) this.#pluck(BASS[bar % 4] + (n === 4 ? 19 : 12), when, 0.17);
    if (t === CUE.catch) this.#kick(when);
    if (t === CUE.open) [74, 78, 81, 86, 90, 93, 98].forEach((x, j) => this.#pluck(x, when + j * 0.07, 0.15)); // the lid pops
    if (t >= CUE.type && t < CUE.type + 2.5) for (const d of [0, 0.07, 0.15]) this.#hiss(when + d, 3300 + 500 * Math.sin(i * 5 + d * 40), 0.13, 0.03); // keys
    if (D < 0.3) return;
    if (n % 2 === 0) this.#kick(when); else for (const x of chord) this.#pluck(x, when, 0.045);
    if (n % 4 === 2) { this.#hiss(when, 1700, 0.3, 0.13); } this.#hiss(when, 7600, n % 2 ? 0.13 : 0.22, 0.11);
  }
  pause() { clearInterval(this.timer); this.bus?.disconnect(); }
  /** Re-align if the picture lost time to a stall, so drums and feet stay together. */
  follow(clock) { if (this.on && Math.abs(this.ctx.currentTime + 0.04 - this.t0 - clock) > 0.12) this.sync(clock); }
  /** Silence everything while the tab is hidden. */
  async hold(hidden, clock) { if (!this.on) return; if (hidden) { this.pause(); await this.ctx.suspend(); } else { await this.ctx.resume(); this.sync(clock); } }
  /** (Re)start the score from any point on the clock. */
  sync(clock, ahead = 0.6) {
    if (!this.on) return; this.pause(); this.bus = this.ctx.createGain(); this.bus.connect(this.master); this.bus.connect(this.verb); const t0 = (this.t0 = this.ctx.currentTime + 0.04 - clock); let i = Math.ceil(clock / STEP);
    const queue = () => { for (; t0 + i * STEP < this.ctx.currentTime + ahead; i++) if (t0 + i * STEP >= this.ctx.currentTime) this.#tick(i, t0 + i * STEP); }; queue(); this.timer = setInterval(queue, 200);
  }
  chuckle(at = this.ctx?.currentTime) { if (!this.on) return; const c = this.ctx; [0, 0.24, 0.46].forEach((d, i) => { const t = at + d, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = "sawtooth"; o.frequency.setValueAtTime(128 - i * 8, t); o.frequency.exponentialRampToValueAtTime(86, t + 0.2); f.type = "bandpass"; f.frequency.value = 480; f.Q.value = 3; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.21); o.connect(f).connect(g); g.connect(this.master); g.connect(this.verb); o.start(t); o.stop(t + 0.25); }); }
}
