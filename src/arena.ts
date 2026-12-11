import { W, H, ctx, rect } from './gfx';
import { mulberry32 } from './rng';

let bg: HTMLCanvasElement | null = null;
let bgH = 0;
let crowd: { x: number; y: number }[] = [];
export let floorY = 0;

function build() {
  bgH = H;
  bg = document.createElement('canvas');
  bg.width = W;
  bg.height = H;
  const c = bg.getContext('2d')!;
  const r = mulberry32(1987);
  const R = (x: number, y: number, w: number, h: number, col: string) => {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  };
  const cTop = Math.round(H * 0.15);
  const cBot = Math.round(H * 0.4);
  floorY = cBot + 4;

  // sky / dome bands with dithered edges
  const bands = ['#0b0221', '#12042e', '#1a0638', '#240a44'];
  const bh = cTop / bands.length;
  for (let y = 0; y < cTop; y++) {
    const bi = Math.min(bands.length - 1, Math.floor(y / bh));
    R(0, y, W, 1, bands[bi]);
    if (bi < bands.length - 1 && y % bh > bh - 3)
      for (let x = (y % 2); x < W; x += 2) R(x, y, 1, 1, bands[bi + 1]);
  }
  // lighting truss
  R(0, 8, W, 2, '#3a2a55');
  R(0, 10, W, 1, '#1a0f2a');
  for (let x = 6; x < W; x += 24) {
    R(x, 11, 6, 4, '#2a1f40');
    R(x + 1, 13, 4, 2, '#fff6c0');
  }
  // stands
  R(0, cTop, W, cBot - cTop, '#150828');
  const crowdCols = ['#ff2e88', '#00d5ff', '#ffe600', '#6dff3a', '#ff6a00', '#9b5cff', '#ffffff', '#e8202a', '#c68642', '#ffdcc0'];
  crowd = [];
  for (let y = cTop + 5, row = 0; y < cBot - 2; y += 6, row++) {
    R(0, y + 3, W, 1, '#22103a');
    const fade = 0.35 + 0.65 * (row / ((cBot - cTop) / 6));
    for (let x = (row % 2) * 3; x < W; x += 5 + Math.floor(r() * 2)) {
      const col = crowdCols[Math.floor(r() * crowdCols.length)];
      c.globalAlpha = fade * 0.75;
      R(x - 1, y + 1, 4, 3, col);
      c.globalAlpha = fade;
      R(x, y - 1, 2, 2, ['#ffdcc0', '#c68642', '#6e4425', '#e0a874'][Math.floor(r() * 4)]);
      c.globalAlpha = 1;
      if (r() < 0.3) crowd.push({ x, y });
      if (r() < 0.06) { R(x - 2, y - 5, 1, 4, '#ffe600'); R(x - 3, y - 7, 3, 2, '#ffe600'); } // foam finger
    }
  }
  // neon rail
  R(0, cBot, W, 3, '#ff2e88');
  R(0, cBot + 1, W, 1, '#ffd1ec');
  R(0, cBot + 3, W, 1, '#3a0d2a');
  // floor with perspective grid
  R(0, floorY, W, H - floorY, '#1d0636');
  c.fillStyle = '#7a1fa2';
  for (let k = 1; ; k++) {
    const y = floorY + Math.round(k * k * 1.6);
    if (y >= H) break;
    c.fillRect(0, y, W, 1);
  }
  const vx = W / 2;
  for (let i = -12; i <= 12; i++) {
    const x0 = vx + i * 5;
    const x1 = vx + i * 34;
    const steps = H - floorY;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      c.fillStyle = '#5b1580';
      c.fillRect(Math.round(x0 + (x1 - x0) * t), floorY + s, 1, 1);
    }
  }
}

export function drawArena(now: number, opts: { dim?: number; spots?: number } = {}) {
  if (!bg || bgH !== H) build();
  ctx.drawImage(bg!, 0, 0);
  // camera flashes in the crowd
  for (let k = 0; k < 2; k++) {
    if (Math.random() < 0.18 && crowd.length) {
      const p = crowd[Math.floor(Math.random() * crowd.length)];
      rect(p.x - 1, p.y - 1, 3, 3, '#ffffff');
      rect(p.x - 2, p.y, 5, 1, '#ffffff');
    }
  }
  // sweeping spotlights
  const spots = opts.spots ?? 0.09;
  if (spots > 0) {
    ctx.globalAlpha = spots;
    ctx.fillStyle = '#fff6d0';
    for (const [ox, ph] of [[18, 0], [W - 18, 1.7]] as const) {
      const a = Math.sin(now / 1400 + ph) * 0.5;
      const tx = W / 2 + Math.sin(a) * H * 0.9;
      ctx.beginPath();
      ctx.moveTo(ox, 12);
      ctx.lineTo(tx - 26, H);
      ctx.lineTo(tx + 26, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (opts.dim) {
    ctx.fillStyle = `rgba(7,1,15,${opts.dim})`;
    ctx.fillRect(0, 0, W, H);
  }
}

export const PED_BLUE: [string, string] = ['#1e5bff', '#00d5ff'];
export const PED_RED: [string, string] = ['#e8202a', '#ffc400'];

/** Joust-style pedestal; top surface at topY. */
export function pedestal(cx: number, topY: number, w: number, cols: [string, string]) {
  const x = Math.round(cx - w / 2);
  const t = Math.round(topY);
  const h = H - t;
  for (let i = 0; i < w; i++) rect(x + i, t + 4, 1, h, Math.floor(i / 4) % 2 ? cols[1] : cols[0]);
  rect(x, t + 4, 2, h, 'rgba(255,255,255,0.28)');
  rect(x + w - 4, t + 4, 4, h, 'rgba(0,0,0,0.4)');
  rect(x, t + 4, w, 2, 'rgba(0,0,0,0.45)');
  for (let yy = t + 16; yy < H; yy += 14) rect(x, yy, w, 1, 'rgba(0,0,0,0.25)');
  rect(x - 3, t, w + 6, 4, '#d9d9e6');
  rect(x - 3, t, w + 6, 1, '#ffffff');
  rect(x - 3, t + 3, w + 6, 1, '#6a6a80');
  rect(x - 4, t, 1, 4, '#140a1c');
  rect(x + w + 3, t, 1, 4, '#140a1c');
}
