import { settings } from './app';

/** All sound is synthesized with WebAudio — no asset files. */
class Sfx {
  ctx: AudioContext | null = null;
  master!: GainNode;
  sfx!: GainNode;
  mus!: GainNode;
  noiseBuf!: AudioBuffer;
  dist!: Float32Array<ArrayBuffer>;
  private musicTimer: number | null = null;
  private nextNote = 0;
  private step = 0;

  private silentEl: HTMLAudioElement | null = null;

  /** Tiny silent WAV, played through an <audio> element (see unlock). */
  private silentUrl() {
    const sr = 8000, n = sr / 2;
    const buf = new ArrayBuffer(44 + n);
    const v = new DataView(buf);
    const w = (o: number, str: string) => [...str].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
    w(36, 'data'); v.setUint32(40, n, true);
    for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }

  /** Create the AudioContext (iOS audio session is set first). Returns false if unsupported. */
  private ensureCtx(): boolean {
    if (this.ctx) return true;
    // iPhone: ask for "playback" audio so the silent switch doesn't mute the game (Safari 17+).
    // Must happen before the AudioContext exists; changing it later can interrupt the context.
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = 'playback';
    } catch { /* ignore */ }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return false;
    const c = new AC();
    this.ctx = c;
    this.master = c.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(c.destination);
    this.sfx = c.createGain();
    this.sfx.connect(this.master);
    this.mus = c.createGain();
    this.mus.gain.value = 0.32;
    this.mus.connect(this.master);
    const len = c.sampleRate * 2;
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const n = 1024;
    this.dist = new Float32Array(n);
    const k = 60;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      this.dist[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
    }
    c.addEventListener('statechange', () => this.syncMusic());
    return true;
  }

  /**
   * Try to start audio without a tap. Browsers usually refuse (the context stays
   * suspended until the first gesture), but some allow it, e.g. Chrome for sites
   * you play often or Android home-screen installs. Music then starts immediately.
   */
  tryAutoplay() {
    if (!this.ensureCtx()) return;
    if (this.ctx!.state !== 'running') this.ctx!.resume().catch(() => {});
  }

  /** Call from every user gesture. Safe to call repeatedly. */
  unlock() {
    if (!this.ensureCtx()) return;
    const c = this.ctx!;
    // Older iPhones: a looping silent <audio> element switches the page into
    // media-playback mode, which also bypasses the silent switch.
    if (!this.silentEl) {
      const el = document.createElement('audio');
      el.setAttribute('playsinline', '');
      el.setAttribute('x-webkit-airplay', 'deny');
      el.preload = 'auto';
      el.loop = true;
      el.src = this.silentUrl();
      this.silentEl = el;
    }
    if (this.silentEl.paused && document.visibilityState === 'visible') this.silentEl.play().catch(() => {});
    // Resume covers 'suspended' and iOS's 'interrupted' (after a call / backgrounding).
    if (c.state !== 'running') c.resume().catch(() => {});
    // Playing a buffer inside the gesture is what finally unlocks some WebKit versions.
    try {
      const b = c.createBuffer(1, 1, 22050);
      const src = c.createBufferSource();
      src.buffer = b;
      src.connect(c.destination);
      src.start(0);
    } catch { /* ignore */ }
  }

  /** Silence everything while the page is hidden (backgrounded, screen locked, app switched). */
  suspendForBackground() {
    this.silentEl?.pause();
    if (this.musicTimer !== null) { clearInterval(this.musicTimer); this.musicTimer = null; }
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
    try { speechSynthesis.cancel(); } catch { /* ignore */ }
  }

  /** Back in the foreground: resume audio (iOS may still need the next tap). */
  resumeFromBackground() {
    if (!this.ctx) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    this.syncMusic();
  }

  get state(): string {
    return this.ctx ? this.ctx.state : 'not started';
  }

  private get on() {
    return !!this.ctx && settings.sound;
  }
  private get t() {
    return this.ctx!.currentTime;
  }

  tone(f: number, dur: number, type: OscillatorType = 'square', vol = 0.2, when = 0, slideTo?: number, dest?: AudioNode) {
    if (!this.on) return;
    const c = this.ctx!;
    const t = this.t + when;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest ?? this.sfx);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  noise(dur: number, vol = 0.3, type: BiquadFilterType = 'lowpass', freq = 1000, when = 0, freqEnd?: number, q = 1, dest?: AudioNode, attack = 0.002) {
    if (!this.on) return;
    const c = this.ctx!;
    const t = this.t + when;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(dest ?? this.sfx);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  /** Distorted power chord. */
  chord(root: number, when: number, dur: number, vol = 0.18, dest?: AudioNode) {
    if (!this.on) return;
    const c = this.ctx!;
    const t = this.t + when;
    const pre = c.createGain();
    pre.gain.value = 2.5;
    const sh = c.createWaveShaper();
    sh.curve = this.dist;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.setValueAtTime(vol, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    pre.connect(sh).connect(lp).connect(g).connect(dest ?? this.sfx);
    for (const [m, det] of [[1, -6], [1.5, 5], [2, 3]] as const) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = root * m;
      o.detune.value = det;
      o.connect(pre);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  click() { this.tone(900, 0.05, 'square', 0.08); }
  tap() { this.tone(1400, 0.06, 'square', 0.15, 0, 700); this.noise(0.05, 0.2, 'highpass', 3000); }
  beep() { this.tone(520, 0.16, 'square', 0.16); }
  go() { this.tone(1040, 0.35, 'square', 0.18); this.tone(1560, 0.35, 'square', 0.08); }
  locked() { this.tone(660, 0.08, 'square', 0.14); this.tone(990, 0.15, 'square', 0.14, 0.08); }
  buzzer() { this.tone(110, 0.5, 'sawtooth', 0.22); this.tone(116, 0.5, 'sawtooth', 0.22); }
  reveal() { this.tone(300, 0.12, 'triangle', 0.25, 0, 900); this.noise(0.12, 0.15, 'bandpass', 2000); }
  tick() { this.tone(2000, 0.02, 'square', 0.05); }
  wahwah() {
    [0, 0.35, 0.7].forEach((w, i) => this.tone(300 - i * 30, 0.32, 'sawtooth', 0.12, w, 260 - i * 30));
    this.tone(200, 0.9, 'sawtooth', 0.12, 1.05, 120);
  }
  crowd(dur = 2.5, vol = 0.25) {
    this.noise(dur, vol, 'bandpass', 900, 0, 700, 0.6, undefined, 0.25);
    this.noise(dur * 0.8, vol * 0.6, 'bandpass', 2400, 0.1, 1800, 0.8, undefined, 0.3);
  }
  boom() {
    this.noise(1.4, 0.9, 'lowpass', 3000, 0, 60, 1);
    this.tone(140, 0.9, 'sine', 0.7, 0, 30);
  }
  splat() { this.noise(0.25, 0.5, 'lowpass', 1400, 0, 200, 4); this.tone(90, 0.2, 'sine', 0.4, 0, 40); }
  firework() {
    this.noise(0.5, 0.35, 'lowpass', 2500, 0, 200);
    for (let i = 0; i < 6; i++) this.noise(0.04, 0.12, 'highpass', 5000, 0.2 + Math.random() * 0.5);
  }
  sting() {
    const E = 164.8, G = 196, A = 220;
    this.chord(E, 0, 0.14); this.chord(G, 0.15, 0.14); this.chord(A, 0.3, 0.7);
  }
  riff() {
    const E = 82.4, G = 98, A = 110, Bb = 116.5, D = 146.8;
    const seq: [number, number][] = [[E, .12], [E, .12], [G, .12], [E, .12], [A, .12], [E, .12], [Bb, .12], [A, .24], [E * 2, .12], [D, .12], [E * 2, 1.6]];
    let w = 0;
    for (const [f, d] of seq) { this.chord(f * 2, w, d * 0.95, 0.16); w += d; }
    this.crowd(4, 0.3);
  }

  announce(s: string, rate = 0.95) {
    if (!settings.announcer || !settings.sound || !('speechSynthesis' in window)) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(s);
      u.pitch = 0.45;
      u.rate = rate;
      u.volume = 1;
      speechSynthesis.speak(u);
    } catch {
      /* ignore */
    }
  }

  // ---------- menu music: tiny 80s sequencer ----------
  private wantMusic = false;

  /** Request menu music. It begins as soon as the phone actually lets audio play. */
  startMusic() {
    this.wantMusic = true;
    this.syncMusic();
  }
  stopMusic() {
    this.wantMusic = false;
    this.syncMusic();
  }
  /** Start/stop the sequencer to match intent + settings + context state. */
  syncMusic() {
    const run = this.wantMusic && !!this.ctx && this.ctx.state === 'running' && settings.music && settings.sound && document.visibilityState === 'visible';
    if (run && this.musicTimer === null) {
      this.nextNote = this.ctx!.currentTime + 0.1;
      this.step = 0;
      this.musicTimer = window.setInterval(() => this.schedule(), 25);
    } else if (!run && this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
  private schedule() {
    const c = this.ctx!;
    if (c.state !== 'running') return this.syncMusic();
    // If the clock jumped (phone paused/resumed audio), re-anchor instead of bursting or stalling.
    if (this.nextNote < c.currentTime - 0.25 || this.nextNote > c.currentTime + 1) this.nextNote = c.currentTime + 0.05;
    const spb = 60 / 138 / 2; // eighth notes
    const roots = [82.4, 82.4, 65.4, 73.4]; // E E C D
    while (this.nextNote < c.currentTime + 0.15) {
      const when = this.nextNote - c.currentTime;
      const s = this.step % 16;
      const bar = Math.floor(this.step / 16) % 4;
      const root = roots[bar];
      // bass
      this.tone(s % 2 ? root * 2 : root, spb * 0.9, 'sawtooth', 0.18, when, undefined, this.mus);
      // drums
      if (s % 8 === 0) this.tone(150, 0.18, 'sine', 0.8, when, 40, this.mus);
      if (s % 8 === 4) this.noise(0.14, 0.35, 'highpass', 1500, when, undefined, 1, this.mus);
      this.noise(0.03, 0.08, 'highpass', 7000, when, undefined, 1, this.mus);
      // lead arpeggio
      const arp = [4, 3, 2, 3, 4, 6, 4, 3][s % 8];
      if (bar % 2 === 1 || s >= 8) this.tone(root * arp, spb * 0.6, 'square', 0.035, when, undefined, this.mus);
      this.nextNote += spb;
      this.step++;
    }
  }
}

export const sfx = new Sfx();
