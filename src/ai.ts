import { gauss } from './rng';
import type { Look } from './fighter';

export interface Result {
  kind: 'hit' | 'miss' | 'foul';
  err: number; // signed ms (hit only)
}

export interface AIProfile {
  nick: string;
  name: string;
  level: number;
  sd: number; // spread in ms
  bias: number; // tendency early(-)/late(+)
  choke: number; // chance of a big blunder
  chokeSign: number; // -1 early, 1 late, 0 either
  foul: number; // false-start chance
  look?: Partial<Look>;
  taunt: string;
}

export const LEVELS = ['EASY', 'NORMAL', 'HARD', 'BRUTAL', 'RANDOM'];

export const ROSTER: AIProfile[][] = [
  [
    { nick: 'GRANDMA', name: 'DOTTIE DEADLIFT', level: 0, sd: 75, bias: 15, choke: 0.08, chokeSign: 1, foul: 0.03, taunt: 'BACK IN MY DAY WE TAPPED UPHILL!', look: { female: true, hair: 'perm', hairColor: '#f6f6f0', shades: null, top: 'singlet', topColor: '#ff2e88', bottomColor: '#ff2e88' } },
    { nick: 'LIL PROTEIN', name: 'TIMMY SHAKES', level: 0, sd: 90, bias: -30, choke: 0.1, chokeSign: -1, foul: 0.05, taunt: 'I HAD SIX SHAKES FOR BREAKFAST!', look: { female: false, bulk: 0.15, facial: 'none' } },
  ],
  [
    { nick: 'RAWHIDE', name: 'RANDY RAWLINS', level: 1, sd: 62, bias: 15, choke: 0.09, chokeSign: 0, foul: 0.02, taunt: 'YEEHAW, MEAT BRAIN!', look: { female: false, hair: 'mullet', facial: 'horseshoe' } },
    { nick: 'THE ACCOUNTANT', name: 'GARY LEDGERS', level: 1, sd: 55, bias: 8, choke: 0.07, chokeSign: 0, foul: 0.01, taunt: 'I HAVE AUDITED YOUR REFLEXES.', look: { female: false, hair: 'bald', shades: '#b8c0d0', top: 'tank', topColor: '#ffffff' } },
  ],
  [
    { nick: 'SLEDGE', name: 'BRICK HAMMERSTEIN', level: 2, sd: 24, bias: 5, choke: 0.06, chokeSign: 0, foul: 0.01, taunt: 'SLEDGE SMASH. SLEDGE TAP.', look: { female: false, bulk: 1, hair: 'flattop', top: 'none' } },
    { nick: 'VOLTAGE', name: 'VANESSA VOLT', level: 2, sd: 20, bias: -4, choke: 0.05, chokeSign: 0, foul: 0.01, taunt: 'FEEL THE SHOCK, SWEETIE.', look: { female: true, hair: 'rocker', hairColor: '#f2e3a0', pattern: 'bolt', patternColor: '#ffe600' } },
  ],
  [
    { nick: 'THUNDERFLEX', name: 'CHAD THUNDERFLEX', level: 3, sd: 10, bias: 0, choke: 0.14, chokeSign: -1, foul: 0.02, taunt: 'BRO. I TAP IN MY SLEEP.', look: { female: false, bulk: 1, hair: 'flattop', hairColor: '#f2e3a0', shades: '#ff2e88', top: 'none', mouth: 'grin' } },
    { nick: 'THE MACHINE', name: 'UNIT 8008', level: 3, sd: 7, bias: 0, choke: 0.03, chokeSign: 0, foul: 0, taunt: 'HUMAN TIMING: INSUFFICIENT.', look: { female: false, skin: '#b8c4d6', hair: 'bald', shades: '#e8202a', top: 'none', facial: 'none', bands: '#e8202a', bottomColor: '#222222' } },
  ],
];

export function pickAI(level: number): AIProfile {
  const lv = level >= 4 ? Math.floor(Math.random() * 4) : level;
  const pool = ROSTER[lv];
  return pool[Math.floor(Math.random() * pool.length)];
}

export function aiPlay(ai: AIProfile): Result {
  if (Math.random() < ai.foul) return { kind: 'foul', err: 0 };
  let e = ai.bias + gauss() * ai.sd;
  if (Math.random() < ai.choke) {
    const s = ai.chokeSign || (Math.random() < 0.5 ? -1 : 1);
    e = s * (150 + Math.random() * 250);
  }
  return { kind: 'hit', err: e };
}

// ---------- scoring ----------
export const MAX_SCORE = 999;

export function score(r: Result): number {
  if (r.kind !== 'hit') return MAX_SCORE;
  return Math.min(MAX_SCORE, Math.round(Math.abs(r.err)));
}

export function tier(r: Result): { word: string; color: string } {
  if (r.kind === 'foul') return { word: 'FALSE START!', color: '#ff3b1f' };
  if (r.kind === 'miss') return { word: 'ASLEEP!', color: '#8a7fa6' };
  const a = Math.round(Math.abs(r.err));
  if (a === 0) return { word: 'DEAD ON!!', color: 'chrome' };
  if (a < 10) return { word: 'LEGENDARY', color: 'gold' };
  if (a < 30) return { word: 'BEEFCAKE', color: '#ff9a1f' };
  if (a < 60) return { word: 'PUMPED', color: '#6dff3a' };
  if (a < 100) return { word: 'SWEATY', color: '#00d5ff' };
  if (a < 150) return { word: 'DOUGHY', color: '#c9a0ff' };
  return { word: 'WET NOODLE', color: '#8a7fa6' };
}

export function errLabel(r: Result): { num: string; sub: string } {
  if (r.kind === 'foul') return { num: 'FOUL', sub: 'TAPPED EARLY' };
  if (r.kind === 'miss') return { num: 'MISS', sub: 'NO TAP' };
  const a = Math.min(MAX_SCORE, Math.round(Math.abs(r.err)));
  if (a === 0) return { num: '0', sub: 'MS PERFECT' };
  return { num: (r.err < 0 ? '-' : '+') + a, sub: r.err < 0 ? 'MS EARLY' : 'MS LATE' };
}
