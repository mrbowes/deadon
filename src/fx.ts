import { W, H, ctx, rect, text } from './gfx';

const enum K { Dot, Confetti, Gore, Finger, Spark, Smoke, Bone, Eye, Boot }

interface P {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; c: string; s: number; g: number; k: K; drag: number;
  glass?: number; // gore: time at which it smacks into the "screen glass"
  ph: number;
}

interface Drip { x: number; y: number; len: number; max: number; sp: number; c: string; w: number; }
interface Pop { s: string; x: number; y: number; vy: number; life: number; max: number; color: string; scale: number; }

const GORE = ['#8a0303', '#b30000', '#d10f0f', '#6e0000', '#c40a0a'];
const GORE_HI = '#ff4a4a';
const CONF = ['#ff2e88', '#00d5ff', '#ffe600', '#6dff3a', '#ff6a00', '#9b5cff', '#ffffff'];
const R = (a: number, b: number) => a + Math.random() * (b - a);
const pickc = (a: string[]) => a[Math.floor(Math.random() * a.length)];

const FINGER = ['.#..', '.#..', '.#..', '###.', '####', '####', '.##.'];

class FX {
  ps: P[] = [];
  drips: Drip[] = [];
  pops: Pop[] = [];
  splat = document.createElement('canvas');
  sctx = this.splat.getContext('2d')!;
  shake = 0;
  flash = 0;
  flashColor = '#ffffff';
  splatCount = 0;

  ensure() {
    if (this.splat.width !== W || this.splat.height !== H) {
      this.splat.width = W;
      this.splat.height = H;
    }
  }
  clear() {
    this.ps = [];
    this.drips = [];
    this.pops = [];
    this.ensure();
    this.sctx.clearRect(0, 0, W, H);
    this.splatCount = 0;
  }

  private add(p: Partial<P> & { x: number; y: number }) {
    if (this.ps.length > 2500) return;
    this.ps.push({ vx: 0, vy: 0, life: 1000, max: 1000, c: '#fff', s: 1, g: 0, k: K.Dot, drag: 0, ph: Math.random() * 6, ...p } as P);
  }

  confetti(x: number, y: number, n: number, speed = 0.25) {
    for (let i = 0; i < n; i++) {
      const a = R(-Math.PI, 0);
      const v = R(0.05, speed);
      const life = R(1800, 3500);
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, c: pickc(CONF), s: Math.random() < 0.3 ? 2 : 1, g: 0.00018, k: K.Confetti, drag: 0.0025 });
    }
  }
  rain(n: number) {
    for (let i = 0; i < n; i++) {
      const life = R(3000, 5000);
      this.add({ x: R(0, W), y: R(-20, -2), vx: R(-0.01, 0.01), vy: R(0.02, 0.06), life, max: life, c: pickc(CONF), s: Math.random() < 0.3 ? 2 : 1, g: 0.00002, k: K.Confetti, drag: 0 });
    }
  }
  firework(x: number, y: number) {
    const cols = [pickc(CONF), pickc(CONF), '#ffffff'];
    const n = 46;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + R(-0.05, 0.05);
      const v = R(0.06, 0.13);
      const life = R(700, 1300);
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, c: pickc(cols), s: 1, g: 0.00008, k: K.Spark, drag: 0.0015 });
    }
  }
  sparks(x: number, y: number, n: number, col = '#ffe600') {
    for (let i = 0; i < n; i++) {
      const a = R(0, Math.PI * 2), v = R(0.05, 0.2), life = R(250, 600);
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, c: col, s: 1, g: 0.0003, k: K.Spark, drag: 0.003 });
    }
  }
  smoke(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const life = R(900, 1800);
      this.add({ x: x + R(-10, 10), y: y + R(-10, 10), vx: R(-0.03, 0.03), vy: R(-0.05, -0.01), life, max: life, c: pickc(['#cfc6e0', '#a89cc0', '#8a7fa6']), s: Math.floor(R(3, 7)), g: 0, k: K.Smoke, drag: 0.001 });
    }
  }
  fingers(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = R(-Math.PI * 0.95, -Math.PI * 0.05), v = R(0.12, 0.32), life = R(1500, 2600);
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, c: pickc(['#ffe600', '#ff2e88', '#00d5ff', '#6dff3a']), s: 1, g: 0.0005, k: K.Finger, drag: 0.0005 });
    }
  }
  /** loose items: boots/eyeballs/bones for maximum comedy */
  debris(x: number, y: number, kind: 'bone' | 'eye' | 'boot', n: number, col = '#f2ecd8') {
    const k = kind === 'bone' ? K.Bone : kind === 'eye' ? K.Eye : K.Boot;
    for (let i = 0; i < n; i++) {
      const a = R(-Math.PI * 0.9, -Math.PI * 0.1), v = R(0.15, 0.4), life = R(1500, 2500);
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, c: col, s: 1, g: 0.0006, k, drag: 0 });
    }
  }
  gore(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = R(-Math.PI, Math.PI * 0.15) - (Math.random() < 0.5 ? 0 : 0);
      const v = R(0.08, 0.6);
      const life = R(900, 2200);
      const glass = Math.random() < 0.07 ? R(80, 600) : undefined;
      this.add({ x: x + R(-6, 6), y: y + R(-10, 10), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.12, life, max: life, c: pickc(GORE), s: Math.floor(R(1, 4)), g: 0.0006, k: K.Gore, drag: 0.0004, glass });
    }
  }
  /** Splatter that hits the edges (top + sides) of the screen. */
  edgeSplatter(n: number) {
    for (let i = 0; i < n; i++) {
      const side = Math.random();
      let x: number, y: number;
      if (side < 0.4) { x = R(0, W); y = R(0, 14); }
      else if (side < 0.7) { x = R(0, 12); y = R(0, H * 0.85); }
      else { x = R(W - 12, W); y = R(0, H * 0.85); }
      this.splatAt(x, y, R(3, 10));
    }
  }
  splatAt(x: number, y: number, r: number, drip = true) {
    this.ensure();
    const c = this.sctx;
    const blob = (bx: number, by: number, br: number, col: string) => {
      c.fillStyle = col;
      for (let yy = -Math.floor(br); yy <= br; yy++) {
        const hw = Math.floor(Math.sqrt(br * br - yy * yy));
        c.fillRect(Math.round(bx) - hw, Math.round(by) + yy, hw * 2 + 1, 1);
      }
    };
    const col = pickc(GORE);
    blob(x, y, r, col);
    const sats = Math.floor(R(3, 9));
    for (let i = 0; i < sats; i++) {
      const a = R(0, Math.PI * 2), d = R(r * 0.8, r * 2.2);
      blob(x + Math.cos(a) * d, y + Math.sin(a) * d, R(0.6, r * 0.45), col);
    }
    c.fillStyle = GORE_HI;
    c.fillRect(Math.round(x - r * 0.4), Math.round(y - r * 0.4), 2, 1);
    this.splatCount++;
    if (drip && Math.random() < 0.7) {
      const nd = Math.floor(R(1, 3));
      for (let i = 0; i < nd; i++)
        this.drips.push({ x: Math.round(x + R(-r * 0.8, r * 0.8)), y: Math.round(y + r * 0.5), len: 0, max: R(15, 90), sp: R(0.008, 0.03), c: col, w: Math.random() < 0.4 ? 2 : 1 });
    }
  }

  pop(s: string, x: number, y: number, color = 'fire', scale = 2, life = 1200) {
    this.pops.push({ s, x, y, vy: -0.02, life, max: life, color, scale });
  }

  update(dt: number) {
    for (const p of this.ps) {
      p.vy += p.g * dt;
      if (p.drag) { const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vy *= d; }
      if (p.k === K.Confetti) p.x += Math.sin(p.ph + p.life / 120) * 0.02 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.k === K.Gore) {
        if (p.glass !== undefined && p.max - p.life > p.glass) {
          this.splatAt(p.x, p.y, R(2, 5));
          p.life = 0;
        } else if (p.x < 2 || p.x > W - 2 || p.y < 2) {
          this.splatAt(Math.max(1, Math.min(W - 1, p.x)), Math.max(1, p.y), R(2, 6));
          p.life = 0;
        }
      }
    }
    this.ps = this.ps.filter((p) => p.life > 0 && p.y < H + 30);
    if (this.drips.length) {
      const c = this.sctx;
      for (const d of this.drips) {
        if (d.len >= d.max) continue;
        const prev = d.len;
        d.len = Math.min(d.max, d.len + d.sp * dt);
        c.fillStyle = d.c;
        c.fillRect(d.x, Math.round(d.y + prev), d.w, Math.max(1, Math.round(d.len - prev) + 1));
        if (d.len >= d.max) { c.fillRect(d.x - 1, Math.round(d.y + d.len), d.w + 2, 2); }
      }
      this.drips = this.drips.filter((d) => d.len < d.max);
    }
    for (const p of this.pops) { p.y += p.vy * dt; p.life -= dt; }
    this.pops = this.pops.filter((p) => p.life > 0);
    this.shake *= Math.pow(0.0025, dt / 1000);
    if (this.shake < 0.3) this.shake = 0;
    this.flash = Math.max(0, this.flash - dt / 250);
  }

  draw() {
    for (const p of this.ps) {
      const x = Math.round(p.x), y = Math.round(p.y);
      switch (p.k) {
        case K.Confetti: {
          const flip = Math.sin(p.ph + p.life / 90) > 0;
          rect(x, y, flip ? p.s + 1 : 1, p.s, p.c);
          break;
        }
        case K.Spark: {
          ctx.globalAlpha = Math.min(1, (p.life / p.max) * 1.6);
          rect(x, y, 1, 1, p.c);
          rect(Math.round(x - p.vx * 25), Math.round(y - p.vy * 25), 1, 1, p.c);
          ctx.globalAlpha = 1;
          break;
        }
        case K.Smoke: {
          ctx.globalAlpha = (p.life / p.max) * 0.7;
          rect(x - p.s / 2, y - p.s / 2, p.s, p.s, p.c);
          ctx.globalAlpha = 1;
          break;
        }
        case K.Gore: {
          rect(x - 1, y - 1, p.s + 2, p.s + 2, '#3a0000');
          rect(x, y, p.s, p.s, p.c);
          if (p.s > 1) rect(x, y, 1, 1, GORE_HI);
          break;
        }
        case K.Finger: {
          FINGER.forEach((row, j) => row.split('').forEach((ch, i) => { if (ch === '#') rect(x + i, y + j, 1, 1, p.c); }));
          rect(x, y + 4, 4, 1, '#00000055');
          break;
        }
        case K.Bone:
          rect(x - 2, y, 5, 1, p.c); rect(x - 3, y - 1, 2, 3, p.c); rect(x + 2, y - 1, 2, 3, p.c);
          break;
        case K.Eye:
          rect(x - 1, y - 1, 3, 3, '#f4f4f4'); rect(x, y, 1, 1, '#111'); rect(x + 1, y + 1, 2, 1, '#b30000');
          break;
        case K.Boot:
          rect(x - 3, y - 4, 4, 5, p.c); rect(x - 3, y, 7, 2, p.c); rect(x - 3, y + 2, 7, 1, '#111');
          break;
        default:
          rect(x, y, p.s, p.s, p.c);
      }
    }
    for (const p of this.pops) {
      const k = p.life / p.max;
      if (k < 0.25 && Math.floor(p.life / 60) % 2) continue;
      text(p.s, p.x, p.y, { color: p.color, scale: p.scale, align: 'center', outline: '#140a1c' });
    }
  }

  drawOverlay() {
    if (this.splatCount || this.drips.length) ctx.drawImage(this.splat, 0, 0);
    if (this.flash > 0) {
      ctx.globalAlpha = Math.min(1, this.flash);
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  offset() {
    if (!this.shake) return { x: 0, y: 0 };
    return { x: Math.round((Math.random() * 2 - 1) * this.shake), y: Math.round((Math.random() * 2 - 1) * this.shake) };
  }

  hit(amount: number, flash = 0, color = '#ffffff') {
    this.shake = Math.max(this.shake, amount);
    if (flash) { this.flash = flash; this.flashColor = color; }
  }
}


export const fx = new FX();
