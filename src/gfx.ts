import { glyphs } from './font';

/** Logical resolution: fixed width, height follows the phone's aspect ratio. */
export const W = 216;
export let H = 384;

export const canvas = document.getElementById('game') as HTMLCanvasElement;
export const ctx = canvas.getContext('2d', { alpha: false })!;

let cssScale = 1;
let offX = 0;
let offY = 0;

/**
 * Padding (in game pixels) reserved above and below the playfield. Every screen
 * is drawn inside it, so no text sits under a phone's notch, status bar or
 * rounded corners, and nothing hugs the home-indicator area at the bottom.
 */
export let TOP = 12;
export let BOT = 0;
const MIN_TOP_CSS = 20; // the requested minimum, in CSS pixels

/** Device safe-area insets (notch, home indicator) in CSS pixels. */
function safeInsets() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const r = { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
  probe.remove();
  return r;
}

export function resize() {
  const iw = window.innerWidth;
  const ih = window.innerHeight;
  const ins = safeInsets();
  // first pass: approximate scale from the full aspect ratio
  const approx = iw / W;
  TOP = Math.ceil((Math.max(MIN_TOP_CSS, ins.top + 8)) / approx);
  BOT = Math.ceil(ins.bottom / approx);
  const total = ih >= iw ? Math.round((W * ih) / iw) : 384 + TOP + BOT;
  H = Math.max(360, Math.min(468, total - TOP - BOT));
  canvas.width = W;
  canvas.height = H + TOP + BOT;
  cssScale = Math.min(iw / W, ih / canvas.height);
  const cw = W * cssScale;
  const ch = canvas.height * cssScale;
  offX = (iw - cw) / 2;
  offY = (ih - ch) / 2;
  canvas.style.width = cw + 'px';
  canvas.style.height = ch + 'px';
  canvas.style.left = offX + 'px';
  canvas.style.top = offY + 'px';
  ctx.imageSmoothingEnabled = false;
}

export function toGame(clientX: number, clientY: number) {
  return { x: (clientX - offX) / cssScale, y: (clientY - offY) / cssScale - TOP };
}

// ---------- pixel primitives ----------
export function rect(x: number, y: number, w: number, h: number, c: string) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function px(x: number, y: number, c: string) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

export function line(x0: number, y0: number, x1: number, y1: number, c: string, t = 1) {
  ctx.fillStyle = c;
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
  const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  const o = Math.floor(t / 2);
  for (let guard = 0; guard < 2000; guard++) {
    ctx.fillRect(x0 - o, y0 - o, t, t);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

export function disc(cx: number, cy: number, r: number, c: string) {
  ctx.fillStyle = c;
  const icx = Math.round(cx), icy = Math.round(cy);
  const R = Math.floor(r);
  for (let y = -R; y <= R; y++) {
    const hw = Math.floor(Math.sqrt(r * r - y * y));
    ctx.fillRect(icx - hw, icy + y, hw * 2 + 1, 1);
  }
}

/** Filled annulus between radii r0 and r1. */
export function ring(cx: number, cy: number, r0: number, r1: number, c: string) {
  ctx.fillStyle = c;
  const icx = Math.round(cx), icy = Math.round(cy);
  const R = Math.ceil(r1);
  for (let y = -R; y <= R; y++) {
    if (Math.abs(y) > r1) continue;
    const xo = Math.floor(Math.sqrt(r1 * r1 - y * y));
    if (Math.abs(y) < r0) {
      const xi = Math.ceil(Math.sqrt(r0 * r0 - y * y));
      const w = Math.max(1, xo - xi + 1);
      ctx.fillRect(icx - xo, icy + y, w, 1);
      ctx.fillRect(icx + xo - w + 1, icy + y, w, 1);
    } else {
      ctx.fillRect(icx - xo, icy + y, xo * 2 + 1, 1);
    }
  }
}

/** Dotted circle outline. */
export function dotCircle(cx: number, cy: number, r: number, c: string, step = 0.08, size = 1) {
  ctx.fillStyle = c;
  for (let a = 0; a < Math.PI * 2; a += step) {
    ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), size, size);
  }
}

export function panel(x: number, y: number, w: number, h: number, fill = '#140a24', border = '#ff2e88') {
  rect(x, y, w, h, border);
  rect(x + 1, y + 1, w - 2, h - 2, '#07010f');
  rect(x + 2, y + 2, w - 4, h - 4, fill);
}

// ---------- text ----------
const ADV = 6;
const CHARS = Object.keys(glyphs);
const INDEX: Record<string, number> = {};
CHARS.forEach((c, i) => (INDEX[c] = i));

export const GRADIENTS: Record<string, string[]> = {
  chrome: ['#bfe9ff', '#ffffff', '#8ccaff', '#2a4a8a', '#ff9d2e', '#ffd27a', '#fff4d6'],
  fire: ['#fff6a0', '#ffe066', '#ffc233', '#ff9a1f', '#ff6a13', '#e83a0e', '#a8160b'],
  neon: ['#ffd1ec', '#ff8fcf', '#ff2e88', '#ff2e88', '#d1006a', '#a0005a', '#70003f'],
  ice: ['#ffffff', '#d4fbff', '#8af3ff', '#00d5ff', '#00a6d6', '#0077b0', '#004a80'],
  gold: ['#fff8d0', '#ffe680', '#ffd000', '#ffb000', '#e08a00', '#b86a00', '#804000'],
};

const atlases = new Map<string, HTMLCanvasElement>();
function atlas(color: string): HTMLCanvasElement {
  let a = atlases.get(color);
  if (a) return a;
  a = document.createElement('canvas');
  a.width = CHARS.length * 5;
  a.height = 7;
  const c = a.getContext('2d')!;
  const grad = GRADIENTS[color];
  CHARS.forEach((ch, gi) => {
    const g = glyphs[ch];
    for (let i = 0; i < 35; i++) {
      if (!g[i]) continue;
      const y = Math.floor(i / 5);
      c.fillStyle = grad ? grad[y] : color;
      c.fillRect(gi * 5 + (i % 5), y, 1, 1);
    }
  });
  atlases.set(color, a);
  return a;
}

export function textWidth(s: string, scale = 1) {
  return s.length ? (s.length * ADV - 1) * scale : 0;
}

export interface TextOpts {
  color?: string;
  scale?: number;
  align?: 'left' | 'center' | 'right';
  outline?: string;
  outlineW?: number;
  shadow?: string;
}

function run(a: HTMLCanvasElement, s: string, x: number, y: number, sc: number) {
  for (let i = 0; i < s.length; i++) {
    const gi = INDEX[s[i]];
    if (gi === undefined) continue;
    ctx.drawImage(a, gi * 5, 0, 5, 7, x + i * ADV * sc, y, 5 * sc, 7 * sc);
  }
}

export function text(str: string, x: number, y: number, o: TextOpts = {}) {
  const s = str.toUpperCase();
  const sc = o.scale ?? 1;
  const w = textWidth(s, sc);
  let x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
  x0 = Math.round(x0);
  y = Math.round(y);
  if (o.shadow) run(atlas(o.shadow), s, x0 + Math.max(1, sc >> 1), y + Math.max(1, sc >> 1), sc);
  if (o.outline) {
    const a = atlas(o.outline);
    const k = o.outlineW ?? 1;
    for (let dy = -k; dy <= k; dy++)
      for (let dx = -k; dx <= k; dx++) if (dx || dy) run(a, s, x0 + dx, y + dy, sc);
  }
  run(atlas(o.color ?? '#ffffff'), s, x0, y, sc);
}

/** Word-wrap to a pixel width. */
export function wrap(s: string, maxW: number, scale = 1): string[] {
  const words = s.toUpperCase().split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (textWidth(t, scale) > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

export function textBlock(s: string, x: number, y: number, maxW: number, o: TextOpts = {}, lh = 10) {
  const lines = wrap(s, maxW, o.scale ?? 1);
  lines.forEach((l, i) => text(l, x, y + i * lh, o));
  return lines.length * lh;
}

// ---------- tiny sprites ----------
const SKULL = ['.#####.', '#######', '#oo#oo#', '#oo#oo#', '###o###', '.#####.', '.#o#o#.'];
export function skull(cx: number, cy: number, s = 1) {
  const x0 = Math.round(cx - 3.5 * s), y0 = Math.round(cy - 3.5 * s);
  for (let y = 0; y < 7; y++)
    for (let x = 0; x < 7; x++) {
      const ch = SKULL[y][x];
      if (ch === '.') continue;
      // dark outline around
      rect(x0 + x * s - 1, y0 + y * s, s + 2, s, '#1a0a1f');
      rect(x0 + x * s, y0 + y * s - 1, s, s + 2, '#1a0a1f');
    }
  for (let y = 0; y < 7; y++)
    for (let x = 0; x < 7; x++) {
      const ch = SKULL[y][x];
      if (ch === '#') rect(x0 + x * s, y0 + y * s, s, s, '#f4efe0');
      else if (ch === 'o') rect(x0 + x * s, y0 + y * s, s, s, '#1a0a1f');
    }
}

/** Version label, bottom-right corner. */
export function versionTag() {
  text(`V${__APP_VERSION__}`, W - 3, H - 10, { color: '#c9b8ff', align: 'right', outline: '#140a1c' });
}
