import { W, H, rect, px, line, disc, ring, dotCircle, text, skull } from './gfx';
import { RNG, rr, ri } from './rng';

/**
 * Every challenge is deterministic from its RNG seed, so both players get the
 * exact same layout and speeds. Each one exposes `targets`: the moments (ms
 * after the challenge starts) when the indicator is exactly on target.
 * Score = tap time minus the nearest target time.
 */
export interface ChallengeInst {
  duration: number;
  targets: number[];
  /** revealed = draw hidden info too (used for the frozen post-tap frame) */
  draw(t: number, revealed?: boolean): void;
}
export interface ChallengeDef {
  id: string;
  name: string;
  tip: string;
  create(r: RNG): ChallengeInst;
  /** Small picture for the "next event" preview, centred on (cx, cy), about 40px. */
  icon(cx: number, cy: number): void;
}

const TAU = Math.PI * 2;
const DARK = '#140a24';
const TRACK = '#3b2a66';
const TICK = '#6b5a99';
const HOT = '#ff2e88';
const CHROME = '#e8f4ff';
const YEL = '#ffe600';
const CY = () => Math.round(H * 0.5);

const wrapPi = (a: number) => {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
};

/** Times where f crosses zero. `wrapped` ignores ±π jumps of angle differences. */
function crossings(f: (t: number) => number, dur: number, wrapped = false, from = 0, step = 0.5): number[] {
  const out: number[] = [];
  let pt = from, pv = f(from);
  for (let t = from + step; t <= dur; t += step) {
    const v = f(t);
    if ((pv < 0 && v >= 0) || (pv > 0 && v <= 0)) {
      if (!wrapped || Math.abs(v - pv) < 1) {
        const tt = pt + (t - pt) * (pv / (pv - v));
        if (!out.length || tt - out[out.length - 1] > 5) out.push(tt);
      }
    }
    pt = t;
    pv = v;
  }
  return out;
}

// ---------- shared drawing ----------
function dial(cx: number, cy: number, R: number, th: number, accent: string) {
  ring(cx, cy, R - 4, R + 3, DARK);
  ring(cx, cy, R - 3, R + 2, TRACK);
  for (let a = 0; a < TAU; a += TAU / 24) px(cx + Math.cos(a) * (R - 6), cy + Math.sin(a) * (R - 6), TICK);
  for (let a = th - 0.07; a <= th + 0.07; a += 0.008)
    for (let k = R - 3; k <= R + 2; k++) px(cx + Math.cos(a) * k, cy + Math.sin(a) * k, accent);
  skull(cx + Math.cos(th) * (R + 13), cy + Math.sin(th) * (R + 13));
}

function blade(cx: number, cy: number, R: number, a: number) {
  const ex = cx + Math.cos(a) * (R + 4), ey = cy + Math.sin(a) * (R + 4);
  line(cx, cy, ex, ey, DARK, 4);
  line(cx, cy, ex, ey, CHROME, 2);
  disc(ex, ey, 3, DARK);
  disc(ex, ey, 2, YEL);
  disc(cx, cy, 6, DARK);
  disc(cx, cy, 5, '#ff6a00');
  disc(cx - 1, cy - 1, 2, '#ffc27a');
}

const X0 = 24, X1 = W - 24;
function trackH(cy: number, ut: number) {
  rect(X0 - 4, cy - 5, X1 - X0 + 8, 10, DARK);
  rect(X0 - 3, cy - 4, X1 - X0 + 6, 8, TRACK);
  rect(X0 - 3, cy - 4, X1 - X0 + 6, 1, '#5a4790');
  for (let i = 0; i <= 10; i++) rect(X0 + ((X1 - X0) * i) / 10, cy + 6, 1, 3, TICK);
  const tx = X0 + (X1 - X0) * ut;
  rect(tx - 1, cy - 7, 3, 14, HOT);
  rect(tx, cy - 7, 1, 14, '#ffd1ec');
  skull(tx, cy - 17);
}
function indicatorV(x: number, cy: number) {
  const ix = Math.round(x);
  rect(ix - 2, cy - 13, 5, 26, DARK);
  rect(ix - 1, cy - 12, 3, 24, CHROME);
  rect(ix, cy - 12, 1, 24, '#ffffff');
  rect(ix - 1, cy - 12, 3, 3, YEL);
  rect(ix - 1, cy + 9, 3, 3, YEL);
}

function dumbbell(cx: number, cy: number) {
  const x = Math.round(cx), y = Math.round(cy);
  rect(x - 10, y - 2, 20, 4, DARK);
  rect(x - 9, y - 1, 18, 2, '#c0c0c0');
  for (const s of [-1, 1]) {
    const px0 = s < 0 ? x - 16 : x + 9;
    rect(px0 - 1, y - 8, 9, 16, DARK);
    rect(px0, y - 7, 7, 14, '#2b2b33');
    rect(px0, y - 7, 2, 14, '#55556a');
  }
  rect(x - 9, y, 18, 1, '#ffffff');
}

// ---------- challenge definitions ----------
const spin: ChallengeDef = {
  id: 'spin', name: 'SPIN CYCLE', tip: 'TAP WHEN THE BLADE HITS THE SKULL. IT SPEEDS UP!',
  create(r) {
    const R = 62, th = rr(r, 0, TAU), dir = r() < 0.5 ? -1 : 1, w0 = rr(r, 4.6, 6), acc = rr(r, 1.6, 3);
    const tau1 = rr(r, 0.75, 0.95); // first pass lands here, then each pass comes faster
    const a0 = th - dir * (w0 * tau1 + 0.5 * acc * tau1 * tau1);
    const ang = (t: number) => { const s = Math.max(0, t) / 1000; return a0 + dir * (w0 * s + 0.5 * acc * s * s); };
    const duration = 3700;
    const targets = crossings((t) => wrapPi(ang(t) - th), duration, true).filter((t) => t > 250);
    return { duration, targets, draw(t) { const cx = W / 2, cy = CY(); dial(cx, cy, R, th, HOT); blade(cx, cy, R, ang(t)); } };
  },
  icon(cx, cy) {
    ring(cx, cy, 13, 16, TRACK);
    for (let a = 0.6; a <= 0.85; a += 0.03) for (let k = 13; k <= 16; k++) px(cx + Math.cos(a) * k, cy + Math.sin(a) * k, HOT);
    line(cx, cy, cx + 10, cy - 10, CHROME, 2);
    disc(cx, cy, 3, '#ff6a00');
    text('>>', cx, cy + 20, { color: YEL, align: 'center' });
  },
};

const reverse: ChallengeDef = {
  id: 'reverse', name: 'WHIPLASH', tip: 'TAP WHEN THE BLADE HITS THE SKULL. WATCH OUT FOR THE REVERSE!',
  create(r) {
    const R = 62, th = rr(r, 0, TAU), dir = r() < 0.5 ? -1 : 1, w1 = rr(r, 5, 6.4), w2 = w1 * rr(r, 1.1, 1.35), sf = rr(r, 1.3, 2.6);
    const a0 = th - dir * w1 * rr(r, 0.7, 0.95);
    const ang = (t: number) => { const s = Math.max(0, t) / 1000; return s < sf ? a0 + dir * w1 * s : a0 + dir * (w1 * sf - w2 * (s - sf)); };
    const duration = 4600;
    const targets = crossings((t) => wrapPi(ang(t) - th), duration, true).filter((t) => t > 250);
    return {
      duration, targets,
      draw(t) {
        const cx = W / 2, cy = CY();
        dial(cx, cy, R, th, '#00d5ff');
        blade(cx, cy, R, ang(t));
        const flipped = t / 1000 >= sf;
        const d = flipped ? -dir : dir;
        text(d > 0 ? '>>>' : '<<<', cx, cy + R + 14, { color: flipped ? YEL : TICK, align: 'center' });
        if (flipped && t / 1000 < sf + 0.5) text('REVERSE!', cx, cy - R - 30, { color: 'fire', scale: 2, align: 'center', outline: DARK });
      },
    };
  },
  icon(cx, cy) {
    ring(cx, cy, 13, 16, TRACK);
    for (let a = 2.2; a <= 2.45; a += 0.03) for (let k = 13; k <= 16; k++) px(cx + Math.cos(a) * k, cy + Math.sin(a) * k, '#00d5ff');
    line(cx, cy, cx + 10, cy - 10, CHROME, 2);
    disc(cx, cy, 3, '#ff6a00');
    text('<>', cx, cy + 20, { color: YEL, align: 'center' });
  },
};

const sweep: ChallengeDef = {
  id: 'sweep', name: 'THE SWEEP', tip: 'ONE PASS ONLY. TAP WHEN THE BAR HITS THE SKULL.',
  create(r) {
    const d = rr(r, 300, 900), T = rr(r, 1100, 1700), ut = rr(r, 0.5, 0.9);
    const u = (t: number) => Math.min(1, Math.max(0, (t - d) / T));
    return {
      duration: d + T + 450, targets: [d + ut * T],
      draw(t) { const cy = CY(); trackH(cy, ut); indicatorV(X0 + (X1 - X0) * u(t), cy); text('ONE SHOT', W / 2, cy + 22, { color: TICK, align: 'center' }); },
    };
  },
  icon(cx, cy) {
    rect(cx - 18, cy - 3, 36, 6, TRACK);
    rect(cx + 8, cy - 5, 2, 10, HOT);
    rect(cx - 8, cy - 9, 3, 18, CHROME);
    text('>', cx + 14, cy + 9, { color: YEL });
  },
};

const pingpong: ChallengeDef = {
  id: 'pingpong', name: 'PING PONG PAIN', tip: 'IT BOUNCES FASTER EVERY PASS. TAP ON THE SKULL!',
  create(r) {
    const d = 300, legs: number[] = [], starts: number[] = [];
    let L = rr(r, 1000, 1250);
    for (let i = 0; i < 5; i++) { legs.push(L); L *= 0.8; }
    let acc = d;
    for (const l of legs) { starts.push(acc); acc += l; }
    const end = acc, ut = rr(r, 0.22, 0.78);
    const u = (t: number) => {
      if (t < d) return 0;
      if (t >= end) return legs.length % 2 ? 1 : 0;
      let i = 0;
      while (i < legs.length - 1 && t >= starts[i + 1]) i++;
      const p = (t - starts[i]) / legs[i];
      return i % 2 === 0 ? p : 1 - p;
    };
    const legAt = (t: number) => { let i = 0; while (i < legs.length - 1 && t >= starts[i + 1]) i++; return i; };
    return {
      duration: end + 250,
      targets: legs.map((l, i) => starts[i] + (i % 2 === 0 ? ut : 1 - ut) * l),
      draw(t) {
        const cy = CY();
        trackH(cy, ut);
        rect(X0 - 8, cy - 9, 3, 18, HOT); rect(X1 + 5, cy - 9, 3, 18, HOT);
        indicatorV(X0 + (X1 - X0) * u(t), cy);
        const pass = Math.min(5, legAt(Math.max(0, t)) + 1);
        text(`PASS ${pass}/5`, W / 2, cy + 22, { color: pass >= 4 ? HOT : TICK, align: 'center' });
      },
    };
  },
  icon(cx, cy) {
    rect(cx - 18, cy - 3, 36, 6, TRACK);
    rect(cx - 21, cy - 6, 2, 12, HOT); rect(cx + 19, cy - 6, 2, 12, HOT);
    rect(cx - 1, cy - 2, 2, 4, HOT);
    rect(cx + 6, cy - 9, 3, 18, CHROME);
    text('<>', cx, cy + 11, { color: YEL, align: 'center' });
  },
};

const vanish: ChallengeDef = {
  id: 'vanish', name: 'GHOST BAR', tip: 'THE BAR VANISHES! TAP WHEN IT WOULD HIT THE SKULL.',
  create(r) {
    const d = rr(r, 300, 600), T = rr(r, 1200, 1600), ut = rr(r, 0.62, 0.88), hide = ut - rr(r, 0.28, 0.4);
    const u = (t: number) => Math.min(1, Math.max(0, (t - d) / T));
    return {
      duration: d + T + 400, targets: [d + ut * T],
      draw(t, revealed) {
        const cy = CY();
        trackH(cy, ut);
        const hx = X0 + (X1 - X0) * hide;
        for (let y = cy - 4; y < cy + 4; y++) for (let x = Math.round(hx); x < X1 + 3; x++) if ((x + y) % 2 === 0) px(x, y, DARK);
        rect(hx, cy - 10, 1, 20, '#9b5cff');
        text('FOG', (hx + X1) / 2, cy + 22, { color: '#9b5cff', align: 'center' });
        if (revealed || u(t) < hide) indicatorV(X0 + (X1 - X0) * u(t), cy);
      },
    };
  },
  icon(cx, cy) {
    rect(cx - 18, cy - 3, 36, 6, TRACK);
    for (let y = cy - 3; y < cy + 3; y++) for (let x = cx; x < cx + 18; x++) if ((x + y) % 2 === 0) px(x, y, DARK);
    rect(cx + 11, cy - 5, 2, 10, HOT);
    rect(cx - 10, cy - 9, 3, 18, CHROME);
    text('?', cx + 6, cy - 16, { color: '#9b5cff' });
  },
};

const shrink: ChallengeDef = {
  id: 'shrink', name: 'RING OF DOOM', tip: 'TAP WHEN THE SHRINKING RING MATCHES THE PINK CIRCLE.',
  create(r) {
    const d = rr(r, 250, 600), T = rr(r, 1500, 2100), r0 = 92, rt = rr(r, 20, 52);
    const rad = (t: number) => (t < d ? r0 : r0 * (1 - Math.pow(Math.min(1, (t - d) / T), 1.35)));
    const duration = d + T + 300;
    return {
      duration, targets: crossings((t) => rad(t) - rt, duration),
      draw(t) {
        const cx = W / 2, cy = CY();
        dotCircle(cx, cy, rt - 1, HOT, 0.05, 1);
        dotCircle(cx, cy, rt, HOT, 0.05, 1);
        dotCircle(cx, cy, rt + 1, '#ffd1ec', 0.12, 1);
        skull(cx, cy, 2);
        const k = rad(t);
        if (k > 2) { ring(cx, cy, k - 2.5, k + 2.5, DARK); ring(cx, cy, k - 1, k + 1, CHROME); }
      },
    };
  },
  icon(cx, cy) {
    dotCircle(cx, cy, 8, HOT, 0.2);
    ring(cx, cy, 15, 17, CHROME);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { px(cx + dx * 12, cy + dy * 12, YEL); px(cx + dx * 11, cy + dy * 11, YEL); }
    skull(cx, cy);
  },
};

const clock: ChallengeDef = {
  id: 'clock', name: 'BLIND CLOCK', tip: 'TAP AT EXACTLY THE TIME SHOWN. THE CLOCK GOES DARK AFTER 1 SECOND!',
  create(r) {
    const T = 2000 + 250 * ri(r, 0, 8), show = 1000;
    return {
      duration: T + 1300, targets: [T],
      draw(t, revealed) {
        const cx = W / 2, cy = CY();
        text('TAP AT', cx, cy - 64, { color: YEL, scale: 2, align: 'center', outline: DARK });
        text((T / 1000).toFixed(3), cx, cy - 46, { color: 'neon', scale: 3, align: 'center', outline: DARK });
        text('SECONDS', cx, cy - 22, { color: '#ff8fcf', align: 'center' });
        const shown = revealed || t < show;
        rect(cx - 66, cy - 6, 132, 42, DARK);
        rect(cx - 64, cy - 4, 128, 38, '#061a0c');
        const s = shown ? (Math.max(0, t) / 1000).toFixed(3) : '?.???';
        text(s, cx, cy + 2, { color: shown ? '#6dff3a' : '#1f5a22', scale: 4, align: 'center' });
        if (!shown) text('COUNT IN YOUR HEAD!', cx, cy + 44, { color: '#9b5cff', align: 'center' });
      },
    };
  },
  icon(cx, cy) {
    rect(cx - 19, cy - 9, 38, 18, DARK);
    rect(cx - 18, cy - 8, 36, 16, '#061a0c');
    text('?.??', cx, cy - 3, { color: '#6dff3a', align: 'center' });
  },
};

const power: ChallengeDef = {
  id: 'power', name: 'POWER SURGE', tip: 'TAP WHEN THE POWER HITS THE PINK LINE. UP OR DOWN!',
  create(r) {
    const d = rr(r, 200, 450), T1 = rr(r, 950, 1300), T2 = rr(r, 800, 1100), ut = rr(r, 0.6, 0.9);
    const u = (t: number) => {
      if (t < d) return 0;
      if (t < d + T1) return Math.pow((t - d) / T1, 1.7);
      if (t < d + T1 + T2) return 1 - Math.pow((t - d - T1) / T2, 1.7);
      return 0;
    };
    const duration = d + T1 + T2 + 250;
    return {
      duration, targets: crossings((t) => u(t) - ut, duration),
      draw(t) {
        const cx = W / 2, cy = CY(), hgt = 150, yb = cy + 75, x = cx - 10;
        rect(x - 3, yb - hgt - 3, 26, hgt + 6, DARK);
        rect(x - 1, yb - hgt - 1, 22, hgt + 2, '#0a0418');
        const fill = Math.round(u(t) * hgt);
        for (let i = 0; i < fill; i++) {
          const f = i / hgt;
          rect(x, yb - i - 1, 20, 1, f < 0.5 ? '#6dff3a' : f < 0.8 ? YEL : '#ff3b1f');
        }
        rect(x, yb - fill, 20, 1, '#ffffff');
        const ty = Math.round(yb - ut * hgt);
        rect(x - 8, ty - 1, 36, 3, DARK);
        rect(x - 7, ty, 34, 1, HOT);
        skull(x + 38, ty);
        // barbell rides the meter
        const by = yb - fill - 6;
        rect(cx - 34, by - 1, 68, 3, DARK);
        rect(cx - 33, by, 66, 1, '#c0c0c0');
        for (const s of [-1, 1]) { const bx = s < 0 ? cx - 34 : cx + 28; rect(bx, by - 7, 6, 15, DARK); rect(bx + 1, by - 6, 4, 13, '#2b2b33'); }
      },
    };
  },
  icon(cx, cy) {
    rect(cx - 5, cy - 18, 10, 36, DARK);
    rect(cx - 4, cy + 2, 8, 15, '#6dff3a');
    rect(cx - 4, cy - 6, 8, 8, YEL);
    rect(cx - 9, cy - 10, 18, 2, HOT);
    rect(cx - 14, cy - 8, 28, 2, '#c0c0c0');
  },
};

const drop: ChallengeDef = {
  id: 'drop', name: 'DROP ZONE', tip: 'WHEN IT DROPS, TAP AS THE DUMBBELL CROSSES THE LINE.',
  create(r) {
    const d = rr(r, 500, 1400), y0 = -110, yt = rr(r, -20, 90), tf = rr(r, 650, 950);
    const g = (2 * (yt - y0)) / (tf * tf);
    const y = (t: number) => (t < d ? y0 : y0 + 0.5 * g * (t - d) * (t - d));
    return {
      duration: d + tf + 450, targets: [d + tf],
      draw(t) {
        const cx = W / 2, cy = CY();
        for (let x = 6; x < W - 6; x += 5) rect(x, cy + yt, 3, 1, HOT);
        rect(4, cy + yt - 1, 4, 3, HOT); rect(W - 8, cy + yt - 1, 4, 3, HOT);
        skull(W - 16, cy + yt - 10);
        text('CATCH LINE', 8, cy + yt + 4, { color: HOT });
        if (t < d) {
          rect(cx, cy + y0 - 60, 1, 52, '#c8b48a');
          const wob = t > d - 450 ? (Math.floor(t / 50) % 2 ? 1 : -1) : 0;
          dumbbell(cx + wob, cy + y0);
        } else {
          rect(cx, cy + y0 - 60, 1, 30, '#c8b48a');
          dumbbell(cx, cy + y(t));
        }
      },
    };
  },
  icon(cx, cy) {
    rect(cx - 7, cy - 9, 14, 2, '#c0c0c0');
    rect(cx - 11, cy - 13, 4, 10, '#55556a'); rect(cx + 7, cy - 13, 4, 10, '#55556a');
    for (let x = cx - 18; x < cx + 18; x += 4) rect(x, cy + 8, 2, 1, HOT);
    text('V', cx, cy - 2, { color: YEL, align: 'center' });
  },
};

const joust: ChallengeDef = {
  id: 'joust', name: 'JOUST SWING', tip: 'TAP WHEN THE PUGIL STICK SMACKS THE HEAD.',
  create(r) {
    const L = 118, A = rr(r, 0.85, 1.05), w0 = rr(r, 3.6, 4.3), al = rr(r, 0.5, 1.1), p0 = rr(r, 0, TAU), at = rr(r, -0.75, 0.75) * A;
    const ang = (t: number) => { const s = Math.max(0, t) / 1000; return A * Math.sin(p0 + w0 * s + 0.5 * al * s * s); };
    const duration = 3800;
    return {
      duration, targets: crossings((t) => ang(t) - at, duration).filter((t) => t > 450),
      draw(t) {
        const cx = W / 2, py = CY() - 86;
        for (let a = -A; a <= A; a += 0.035) px(cx + Math.sin(a) * L, py + Math.cos(a) * L, '#3b2a66');
        // target: an opponent's head
        const hx = cx + Math.sin(at) * L, hy = py + Math.cos(at) * L;
        disc(hx, hy, 8, DARK);
        disc(hx, hy, 7, '#e0a874');
        rect(hx - 6, hy - 7, 12, 4, '#3b2314');
        rect(hx - 6, hy - 2, 12, 2, '#111111');
        rect(hx - 3, hy + 3, 6, 1, '#5a1010');
        // pugil stick
        const a = ang(t);
        const ex = cx + Math.sin(a) * L, ey = py + Math.cos(a) * L;
        line(cx, py, ex, ey, DARK, 4);
        line(cx, py, ex, ey, '#c8b48a', 2);
        disc(ex, ey, 7, DARK);
        disc(ex, ey, 6, '#ff2e88');
        disc(ex - 2, ey - 2, 2, '#ffd1ec');
        disc(cx, py, 4, DARK);
        disc(cx, py, 3, '#c0c0c0');
      },
    };
  },
  icon(cx, cy) {
    line(cx, cy - 16, cx + 10, cy + 8, '#c8b48a', 2);
    disc(cx, cy - 16, 2, '#c0c0c0');
    disc(cx + 10, cy + 8, 5, '#ff2e88');
    disc(cx - 10, cy + 8, 5, '#e0a874');
    rect(cx - 14, cy + 6, 8, 2, '#111111');
  },
};

const grow: ChallengeDef = {
  id: 'grow', name: 'SHOCKWAVE', tip: 'TAP WHEN THE EXPANDING RING MATCHES THE PINK CIRCLE.',
  create(r) {
    const d = rr(r, 250, 650), T = rr(r, 1500, 2100), r1 = 96, rt = rr(r, 30, 78);
    const rad = (t: number) => (t < d ? 0 : r1 * Math.pow(Math.min(1, (t - d) / T), 1.35));
    const duration = d + T + 300;
    return {
      duration, targets: crossings((t) => rad(t) - rt, duration),
      draw(t) {
        const cx = W / 2, cy = CY();
        dotCircle(cx, cy, rt - 1, HOT, 0.05, 1);
        dotCircle(cx, cy, rt, HOT, 0.05, 1);
        dotCircle(cx, cy, rt + 1, '#ffd1ec', 0.12, 1);
        skull(cx + rt + 10, cy - 10);
        // the bomb at the centre
        const pulse = t < d ? (Math.floor(t / 80) % 2) : 0;
        disc(cx, cy, 7 + pulse, DARK);
        disc(cx, cy, 6 + pulse, '#2b2b33');
        disc(cx - 2, cy - 2, 2, '#55556a');
        rect(cx + 3, cy - 9, 2, 4, '#c8b48a');
        if (t < d) px(cx + 4, cy - 10 - (Math.floor(t / 60) % 2), YEL);
        const k = rad(t);
        if (k > 3) { ring(cx, cy, k - 2.5, k + 2.5, DARK); ring(cx, cy, k - 1, k + 1, CHROME); }
      },
    };
  },
  icon(cx, cy) {
    dotCircle(cx, cy, 15, HOT, 0.12);
    ring(cx, cy, 7, 9, CHROME);
    disc(cx, cy, 3, '#2b2b33');
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { px(cx + dx * 19, cy + dy * 19, YEL); px(cx + dx * 18, cy + dy * 18, YEL); }
  },
};

export const CHALLENGES: ChallengeDef[] = [spin, reverse, sweep, pingpong, vanish, shrink, grow, clock, power, drop, joust];

/** Shuffle-bag so a match rarely repeats a challenge. */
export class ChallengeBag {
  private bag: ChallengeDef[] = [];
  private last = '';
  next(): ChallengeDef {
    if (!this.bag.length) {
      this.bag = [...CHALLENGES].sort(() => Math.random() - 0.5);
      if (this.bag[this.bag.length - 1].id === this.last) this.bag.unshift(this.bag.pop()!);
    }
    const d = this.bag.pop()!;
    this.last = d.id;
    return d;
  }
}

export function nearestError(inst: ChallengeInst, t: number): number {
  let best = Infinity;
  for (const tg of inst.targets) if (Math.abs(t - tg) < Math.abs(best)) best = t - tg;
  return best;
}
