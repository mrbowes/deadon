import { RNG, mulberry32, pick, rr } from './rng';
import { ctx } from './gfx';

/**
 * Procedural pixel-art athletes. Body parts are painted into a grid with
 * part ids; an auto-shader then lights top/left edges and shades bottom/right
 * edges of every part, which gives muscle definition for free. Finally a
 * dark outline is added around the silhouette.
 */

export type RGB = [number, number, number];
export type Pose = 'idle' | 'flex' | 'flex2' | 'hurt';
export const POSES: Pose[] = ['idle', 'flex', 'flex2', 'hurt'];

const hx = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

export const SW = 56;
export const SH = 62;
const CX = 28;

const SKINS = ['#ffdcc0', '#f3c79a', '#e0a874', '#c68642', '#9a6033', '#6e4425', '#4f301c', '#ff9c5b'];
const HAIRC = ['#1c1414', '#3b2314', '#6b4423', '#c99a45', '#f2e3a0', '#f6f6f0', '#a8361b'];
const PUNK = ['#ff2e88', '#2ee6ff', '#7cff3a', '#ffe600'];
const NEON = ['#ff2e88', '#00d5ff', '#ffe600', '#6dff3a', '#ff6a00', '#9b5cff', '#ffffff', '#e8202a', '#1e5bff', '#222222', '#c0c0c0', '#ffc400'];
const SHADES = ['#111111', '#1e1e48', '#3a0d3a', '#b8c0d0', '#ff2e88', '#ffcc00'];

export type HairStyle = 'flattop' | 'mullet' | 'mohawk' | 'bald' | 'rocker' | 'perm' | 'ponytail';
export type Top = 'none' | 'tank' | 'singlet' | 'bra';

export interface Look {
  female: boolean;
  bulk: number;
  skin: string;
  hair: HairStyle;
  hairColor: string;
  facial: 'none' | 'mustache' | 'horseshoe' | 'beard' | 'goatee';
  shades: string | null;
  headband: string | null;
  top: Top;
  topColor: string;
  bottomColor: string;
  pattern: 'none' | 'stripe' | 'bolt' | 'star';
  patternColor: string;
  boots: string;
  bands: string | null;
  kneepads: string | null;
  chestHair: boolean;
  belt: boolean;
  mouth: 'grin' | 'snarl' | 'yell';
}

export type Gender = 'any' | 'f' | 'm';

export function randomLook(r: RNG, gender: Gender = 'any'): Look {
  const roll = r() < 0.5; // always consume one roll so a seed keeps its other traits
  const female = gender === 'any' ? roll : gender === 'f';
  const hair = pick<HairStyle>(r, female ? ['rocker', 'ponytail', 'perm', 'mohawk', 'rocker', 'ponytail'] : ['flattop', 'mullet', 'mohawk', 'bald', 'rocker', 'perm', 'mullet', 'flattop']);
  const hairColor = hair === 'mohawk' && r() < 0.6 ? pick(r, PUNK) : pick(r, HAIRC);
  const top: Top = female ? (r() < 0.55 ? 'bra' : 'singlet') : pick<Top>(r, ['none', 'none', 'none', 'tank', 'singlet']);
  const topColor = pick(r, NEON);
  let patternColor = pick(r, NEON);
  if (patternColor === topColor) patternColor = topColor === '#ffffff' ? '#e8202a' : '#ffffff';
  return {
    female,
    bulk: female ? rr(r, 0.1, 0.6) : rr(r, 0.3, 1),
    skin: pick(r, SKINS),
    hair,
    hairColor,
    facial: female ? 'none' : pick(r, ['none', 'none', 'mustache', 'horseshoe', 'beard', 'goatee'] as const),
    shades: r() < 0.4 ? pick(r, SHADES) : null,
    headband: r() < 0.45 ? pick(r, NEON) : null,
    top,
    topColor,
    bottomColor: top === 'singlet' ? topColor : pick(r, NEON),
    pattern: pick(r, ['none', 'stripe', 'bolt', 'star', 'none'] as const),
    patternColor,
    boots: pick(r, ['#f4f4f4', '#222222', '#e8202a', '#1e5bff', '#ffc400', '#ff2e88']),
    bands: r() < 0.6 ? pick(r, NEON) : null,
    kneepads: r() < 0.3 ? pick(r, ['#222222', '#f4f4f4', '#e8202a']) : null,
    chestHair: !female && r() < 0.3,
    belt: r() < 0.18,
    mouth: pick(r, ['grin', 'snarl', 'grin', 'yell'] as const),
  };
}

// ---------- names ----------
const NICKS = ['TURBO', 'MAYHEM', 'WRECKAGE', 'AVALANCHE', 'BLOWTORCH', 'MEATLOAF', 'JACKHAMMER', 'PILEDRIVER', 'NEON', 'CYCLONE', 'BULLDOZER', 'DYNAMO', 'STAMPEDE', 'VORTEX', 'HURRICANE', 'SLEDGE', 'SUPERNOVA', 'LUGNUT', 'RIPTIDE', 'TSUNAMI', 'MEGATON', 'CRUNCH', 'THUNDER', 'BLITZ', 'HAVOC', 'RAMPAGE', 'TORQUE', 'BONECRUSH', 'NITROUS', 'MAGNUM', 'TITAN', 'FURY', 'HAMMER', 'VIPER', 'BRUISER', 'BEEFCAKE', 'STEAMROLL', 'FLEXX'];
const MF = ['BRICK', 'CHAD', 'RANDY', 'DUKE', 'TANK', 'REX', 'BLAZE', 'MAX', 'BUCK', 'SLADE', 'VINCE', 'DIRK', 'GUNNAR', 'BRUNO', 'ROCCO', 'TODD', 'KURT', 'CHET', 'LANCE', 'HANK', 'STEVE'];
const FF = ['ROXY', 'VANESSA', 'TAWNY', 'JADE', 'BRANDI', 'DESTINY', 'KRYSTAL', 'RAVEN', 'TIFFANY', 'SKYE', 'DOMINIQUE', 'PEPPER', 'STACY', 'DAWN'];
const LAST = ['HAMMERSTEIN', 'THUNDERFLEX', 'MCSTEEL', 'BIGSBY', 'IRONSIDE', 'MCLARGE', 'VOLTAGE', 'POWERS', 'RAWHIDE', 'STRONGARM', 'DEADLIFT', 'MUSCLEWORTH', 'MAXIMUS', 'BLASTWOOD', 'SLAMSON', 'BULKOWSKI', 'GAINSWORTH', 'TREMENDO', 'LIFTWELL', 'CHESTER', 'BRAWNSON', 'SQUATS'];

export interface Fighter {
  seed: number;
  nick: string;
  name: string;
  look: Look;
  sprites: Record<Pose, HTMLCanvasElement>;
}

export function makeFighter(seed: number, over?: { nick?: string; name?: string; look?: Partial<Look>; gender?: Gender }): Fighter {
  const r = mulberry32(seed);
  const look = { ...randomLook(r, over?.gender), ...(over?.look ?? {}) };
  const nick = over?.nick ?? pick(r, NICKS);
  const name = over?.name ?? `${pick(r, look.female ? FF : MF)} ${pick(r, LAST)}`;
  const sprites = {} as Record<Pose, HTMLCanvasElement>;
  for (const p of POSES) {
    const g = new Grid();
    paint(g, look, p);
    sprites[p] = render(g);
  }
  return { seed, nick, name, look, sprites };
}

/** Draw a fighter with feet at (x, feetY). */
export function drawFighter(f: Fighter, pose: Pose, x: number, feetY: number, scale = 1, clipTop = 0) {
  const s = f.sprites[pose];
  const dx = Math.round(x - (SW * scale) / 2);
  const dy = Math.round(feetY - (SH - 1) * scale);
  if (clipTop > 0) {
    ctx.drawImage(s, 0, clipTop, SW, SH - clipTop, dx, dy + clipTop * scale, SW * scale, (SH - clipTop) * scale);
  } else ctx.drawImage(s, dx, dy, SW * scale, SH * scale);
}

// ---------- painter ----------
class Grid {
  col: (RGB | null)[] = new Array(SW * SH).fill(null);
  part = new Int16Array(SW * SH).fill(-1);
  flat = new Uint8Array(SW * SH);
  pid = 0;
  np() {
    return ++this.pid;
  }
  set(x: number, y: number, c: RGB, p: number, flat = false) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 1 || y < 0 || x >= SW - 1 || y >= SH - 1) return;
    const i = y * SW + x;
    this.col[i] = c;
    this.part[i] = p;
    this.flat[i] = flat ? 1 : 0;
  }
  get(x: number, y: number) {
    if (x < 0 || y < 0 || x >= SW || y >= SH) return -1;
    return this.part[y * SW + x];
  }
  rect(x: number, y: number, w: number, h: number, c: RGB, p: number, flat = false) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c, p, flat);
  }
  ell(cx: number, cy: number, rx: number, ry: number, c: RGB, p: number, flat = false) {
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++)
      for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, c, p, flat);
      }
  }
  /** symmetric rect, dx = distance of rect centre from the body centreline */
  rectS(dx: number, y: number, w: number, h: number, c: RGB, side: number, p: number, flat = false) {
    const xl = Math.round(CX - dx - w / 2);
    this.rect(side < 0 ? xl : SW - w - xl, y, w, h, c, p, flat);
  }
  /** horizontal span centred on the body centreline with half-width h */
  span(y: number, h: number, c: RGB, p: number, skip?: (x: number) => boolean) {
    for (let x = Math.ceil(CX - h - 0.5); x <= Math.floor(CX + h - 0.5); x++) if (!skip || !skip(x)) this.set(x, y, c, p);
  }
}

function paint(g: Grid, L: Look, pose: Pose) {
  const b = L.bulk;
  const sh = 10 + Math.round(b * 4) - (L.female ? 1 : 0);
  const wa = 6 + Math.round(b * 1.5) - (L.female ? 1 : 0);
  const skin = hx(L.skin);
  const hair = hx(L.hairColor);
  const dark: RGB = [26, 10, 31];
  const white: RGB = [250, 248, 240];
  const skinDk: RGB = [skin[0] * 0.7, skin[1] * 0.62, skin[2] * 0.6];
  const S = [-1, 1];

  // --- long hair behind the body
  if (L.hair === 'rocker') {
    const p = g.np();
    g.rect(CX - 8, 6, 3, 17, hair, p);
    g.rect(CX + 5, 6, 3, 17, hair, p);
  } else if (L.hair === 'mullet') {
    const p = g.np();
    g.rect(CX - 7, 8, 3, 10, hair, p);
    g.rect(CX + 4, 8, 3, 10, hair, p);
  }

  // --- legs
  for (const s of S) {
    g.ell(CX + s * 5, 44, 4.2 + b * 1.3, 6.5, skin, g.np());
    g.ell(CX + s * 5, 51.5, 2.8 + b * 1.1, 4.2, skin, g.np());
    if (L.kneepads) g.rectS(5, 47, 6, 3, hx(L.kneepads), s, g.np());
    const bp = g.np();
    g.rectS(5, 55, 8, 5, hx(L.boots), s, bp);
    g.rectS(5, 60, 8, 1, dark, s, bp, true);
  }

  // --- torso
  const half = (y: number) => {
    if (y < 20) return sh - 4 + (y - 17);
    if (y <= 34) return sh - 1 + ((wa - (sh - 1)) * (y - 20)) / 14;
    return wa + (y >= 36 ? 0.5 : 0);
  };
  const tp = g.np();
  for (let y = 17; y <= 37; y++) g.span(y, half(y), skin, tp);
  // traps + neck
  const trp = g.np();
  for (let y = 14; y <= 18; y++) g.span(y, 4 + b + ((sh - 3 - 4 - b) * (y - 14)) / 4, skin, trp);
  g.rect(CX - 4 - Math.round(b), 11, 8 + 2 * Math.round(b), 5, skin, g.np());
  // delts
  for (const s of S) g.ell(CX + s * (sh - 1), 20.5, 3.6 + b, 3.4 + b * 0.6, skin, g.np());
  // pecs + abs
  if (!L.female) for (const s of S) g.ell(CX + s * 4.5, 22.5, 5 + b, 3.6, skin, g.np());
  for (let row = 0; row < 3; row++) {
    const y = 27 + row * 3;
    g.rect(CX - 4, y, 4, 3, skin, g.np());
    g.rect(CX, y, 4, 3, skin, g.np());
  }
  if (L.chestHair && L.top === 'none') {
    for (const [x, y] of [[-1, 21], [0, 22], [-1, 23], [0, 24], [1, 21], [-2, 22], [0, 26], [-1, 27], [0, 29], [-1, 31], [0, 33]])
      g.set(CX + x, y, hair, 999, true);
  }

  // --- trunks
  const bot = hx(L.bottomColor);
  const trk = g.np();
  for (let y = 36; y <= 41; y++) g.span(y, wa + 1 + (y - 36) * 0.4, bot, trk);
  g.rect(CX - 1, 42, 2, 1, bot, trk);

  // --- top garment
  const topC = hx(L.topColor);
  const gp = g.np();
  if (L.top === 'tank') {
    for (let y = 19; y <= 37; y++) g.span(y, half(y) - (y < 25 ? 2.5 : 0), topC, gp, (x) => y <= 22 && Math.abs(x + 0.5 - CX) < 4 - (y - 19));
  } else if (L.top === 'singlet') {
    for (const s of S) g.rectS(4.5, 17, 2, 8, topC, s, gp);
    for (let y = 25; y <= 37; y++) g.span(y, half(y) + 0.3, topC, gp);
  } else if (L.top === 'bra') {
    for (const s of S) g.rectS(4, 17, 2, 4, topC, s, gp);
    for (let y = 20; y <= 25; y++) g.span(y, half(y) - 0.5, topC, gp);
  }

  // --- pattern
  const pc = hx(L.patternColor);
  const onCloth = (x: number, y: number) => {
    const p = g.get(x, y);
    return p === gp || p === trk;
  };
  const stamp = (rows: string[], ox: number, oy: number) => {
    rows.forEach((row, j) => row.split('').forEach((ch, i) => {
      if (ch === '#' && onCloth(ox + i, oy + j)) g.set(ox + i, oy + j, pc, 998, true);
    }));
  };
  if (L.pattern === 'stripe') {
    for (let y = 17; y <= 42; y++) for (const x of [CX - 1, CX]) if (onCloth(x, y)) g.set(x, y, pc, 998, true);
  } else if (L.pattern === 'bolt') {
    stamp(['...##', '..##.', '.##..', '####.', '..##.', '.##..', '.#...'], CX - 3, L.top === 'none' || L.top === 'bra' ? 36 : 26);
  } else if (L.pattern === 'star') {
    stamp(['..#..', '#####', '.###.', '.#.#.'], CX - 2, L.top === 'none' || L.top === 'bra' ? 37 : 28);
  }
  if (L.belt && L.top !== 'singlet') {
    const bp = g.np();
    g.rect(CX - wa - 1, 35, 2 * wa + 2, 2, [255, 196, 0], bp);
    g.rect(CX - 3, 33, 6, 5, [255, 230, 128], g.np());
    g.set(CX - 1, 35, [200, 40, 40], 997, true);
    g.set(CX, 35, [200, 40, 40], 997, true);
  }

  // --- arms
  const band = L.bands ? hx(L.bands) : null;
  const armIdle = (s: number) => {
    g.ell(CX + s * (sh + 1.5), 25, 2.6 + b * 1.3, 5.5, skin, g.np());
    g.ell(CX + s * (sh + 2.2), 32.5, 2.1 + b, 4.5, skin, g.np());
    if (band) g.rectS(sh + 2.2, 35, 5, 2, band, s, g.np());
    g.ell(CX + s * (sh + 2.2), 38.6, 2.3, 2.3, skin, g.np());
  };
  const armFlex = (s: number) => {
    g.ell(CX + s * (sh + 3.5), 20.5, 4.6, 2.5 + b * 0.8, skin, g.np());
    g.ell(CX + s * (sh + 4), 17.6, 3.3 + b * 0.6, 2.7 + b * 0.9, skin, g.np());
    g.ell(CX + s * (sh + 8), 12.5, 2.2 + b * 0.7, 5.2, skin, g.np());
    if (band) g.rectS(sh + 8, 9, 5 + Math.round(b), 2, band, s, g.np());
    g.ell(CX + s * (sh + 8), 6.8, 2.5, 2.4, skin, g.np());
  };
  for (const s of S) {
    if (pose === 'flex' || (pose === 'flex2' && s > 0)) armFlex(s);
    else armIdle(s);
  }

  // --- head
  const hp = g.np();
  g.ell(CX, 7, 5, 4, skin, hp);
  g.rect(CX - 5, 7, 10, 6, skin, hp);
  const jaw = L.female ? 8 : 10;
  g.rect(CX - jaw / 2, 13, jaw, 1, skin, hp);
  g.rect(CX - (L.female ? 3 : 4), 14, L.female ? 6 : 8, 1, skin, hp);
  if (!L.female) g.rect(CX - 3, 15, 6, 1, skin, hp);
  for (const s of S) g.rectS(5.5, 8, 1, 3, skin, s, g.np());

  // --- face (flat pixels)
  const F = (x: number, y: number, c: RGB) => g.set(CX + x, y, c, 900, true);
  if (pose === 'hurt') {
    for (const [x, y] of [[-4, 8], [-2, 8], [-3, 9], [-4, 10], [-2, 10], [1, 8], [3, 8], [2, 9], [1, 10], [3, 10]]) F(x, y, dark);
  } else if (L.shades) {
    const sc = hx(L.shades);
    g.rect(CX - 5, 8, 10, 2, sc, 901, true);
    g.rect(CX - 4, 10, 3, 1, sc, 901, true);
    g.rect(CX + 1, 10, 3, 1, sc, 901, true);
    F(-4, 8, white);
    F(1, 8, white);
  } else {
    F(-4, 7, dark); F(-3, 7, dark); F(-2, 8, dark);
    F(3, 7, dark); F(2, 7, dark); F(1, 8, dark);
    F(-4, 9, white); F(-3, 9, dark);
    F(3, 9, white); F(2, 9, dark);
  }
  F(-1, 11, skinDk);
  F(0, 11, skinDk);
  // facial hair
  if (L.facial === 'beard') g.rect(CX - 5, 12, 10, 4, hair, 902, true);
  if (L.facial === 'goatee') g.rect(CX - 1, 14, 2, 2, hair, 902, true);
  // mouth
  const lip: RGB = L.female ? [200, 30, 70] : dark;
  const mouth = pose === 'hurt' ? 'o' : pose === 'idle' ? L.mouth : 'yell';
  if (mouth === 'grin') {
    g.rect(CX - 3, 13, 6, 1, white, 903, true);
    F(-4, 12, lip); F(3, 12, lip);
    F(-3, 14, lip); F(2, 14, lip);
  } else if (mouth === 'snarl') {
    g.rect(CX - 2, 13, 4, 1, lip, 903, true);
    F(-1, 13, white);
  } else if (mouth === 'yell') {
    g.rect(CX - 2, 12, 4, 3, [70, 10, 20], 903, true);
    g.rect(CX - 1, 12, 2, 1, white, 903, true);
    F(-1, 14, [230, 70, 90]); F(0, 14, [230, 70, 90]);
  } else {
    g.rect(CX - 1, 12, 2, 2, dark, 903, true);
  }
  if (L.facial === 'mustache' || L.facial === 'horseshoe') g.rect(CX - 3, 11, 6, 1, hair, 904, true);
  if (L.facial === 'horseshoe') {
    g.rect(CX - 4, 11, 1, 4, hair, 904, true);
    g.rect(CX + 3, 11, 1, 4, hair, 904, true);
  }
  if (pose === 'hurt') F(5, 6, [120, 200, 255]);

  // --- hair on top
  const hr = g.np();
  switch (L.hair) {
    case 'flattop':
      g.rect(CX - 5, 0, 10, 5, hair, hr);
      g.rect(CX - 6, 3, 1, 4, hair, hr);
      g.rect(CX + 5, 3, 1, 4, hair, hr);
      break;
    case 'mullet':
      g.ell(CX, 4.5, 6, 2.8, hair, hr);
      g.rect(CX - 6, 4, 1, 4, hair, hr);
      g.rect(CX + 5, 4, 1, 4, hair, hr);
      break;
    case 'mohawk':
      g.rect(CX - 1, 0, 2, 5, hair, hr);
      for (const y of [0, 2]) { g.set(CX - 2, y, hair, hr); g.set(CX + 1, y + 1, hair, hr); }
      break;
    case 'rocker':
      g.ell(CX, 4.6, 6.4, 3.2, hair, hr);
      g.rect(CX - 7, 4, 2, 9, hair, hr);
      g.rect(CX + 5, 4, 2, 9, hair, hr);
      break;
    case 'perm':
      g.ell(CX, 5, 8, 4.6, hair, hr);
      g.ell(CX - 6.5, 10, 2.6, 4, hair, hr);
      g.ell(CX + 6.5, 10, 2.6, 4, hair, hr);
      for (let y = 0; y < 15; y++) for (let x = CX - 10; x < CX + 10; x++)
        if ((x + y * 2) % 4 === 0 && g.get(x, y) === hr) g.set(x, y, [hair[0] * 0.65, hair[1] * 0.65, hair[2] * 0.65], hr, true);
      g.rect(CX - 5, 7, 10, 1, skin, hp); // forehead
      break;
    case 'ponytail':
      g.ell(CX, 4.6, 6, 3, hair, hr);
      g.rect(CX + 4, 1, 3, 2, hair, hr);
      g.rect(CX + 6, 2, 2, 6, hair, hr);
      break;
    case 'bald':
      g.set(CX - 3, 4, white, 905, true);
      g.set(CX - 2, 4, white, 905, true);
      break;
  }
  if (L.headband) {
    const hb = hx(L.headband);
    g.rect(CX - 6, 5, 12, 2, hb, g.np());
    g.set(CX + 6, 6, hb, 906, true);
    g.set(CX + 7, 7, hb, 906, true);
    g.set(CX + 6, 8, hb, 906, true);
  }
}

function render(g: Grid): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = SW;
  cv.height = SH;
  const c = cv.getContext('2d')!;
  const id = c.createImageData(SW, SH);
  const d = id.data;
  for (let y = 0; y < SH; y++)
    for (let x = 0; x < SW; x++) {
      const i = y * SW + x;
      const col = g.col[i];
      const o = i * 4;
      if (col) {
        let [r, gg, bb] = col;
        if (!g.flat[i]) {
          const p = g.part[i];
          const lit = g.get(x - 1, y) !== p || g.get(x, y - 1) !== p;
          const shd = g.get(x + 1, y) !== p || g.get(x, y + 1) !== p;
          if (lit && !shd) {
            r += (255 - r) * 0.28; gg += (255 - gg) * 0.26; bb += (255 - bb) * 0.2;
          } else if (shd && !lit) {
            r *= 0.68; gg *= 0.6; bb *= 0.66;
          }
        }
        d[o] = r; d[o + 1] = gg; d[o + 2] = bb; d[o + 3] = 255;
      } else {
        const n = (xx: number, yy: number) => xx >= 0 && yy >= 0 && xx < SW && yy < SH && g.col[yy * SW + xx] !== null;
        if (n(x - 1, y) || n(x + 1, y) || n(x, y - 1) || n(x, y + 1)) {
          d[o] = 20; d[o + 1] = 8; d[o + 2] = 28; d[o + 3] = 255;
        }
      }
    }
  c.putImageData(id, 0, 0);
  return cv;
}
