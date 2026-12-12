import { randSeed, mulberry32, pick } from './rng';
import { makeFighter, Fighter } from './fighter';
import type { AIProfile } from './ai';
import { settings } from './app';

/**
 * Tournament run: 9 opponents that get sharper as you climb, then a boss one
 * difficulty level above the chosen one. Only rounds you WIN in matches you WIN
 * score, so a perfect run has a fixed maximum (see MAX_ROUNDS).
 */

export const T_LEVELS = ['EASY', 'NORMAL', 'HARD', 'BRUTAL', 'GODLIKE'];
export const MULT = [1, 1.5, 2, 3];
export const STAGES = 6; // 5 opponents + boss
export const REG_BEST_OF = 3;
export const BOSS_BEST_OF = 5;
export const MAX_ROUNDS = (STAGES - 1) * Math.ceil(REG_BEST_OF / 2) + Math.ceil(BOSS_BEST_OF / 2); // 21
export const FLAWLESS_BONUS = 500;
export const CONTINUE_COST = 2000;
export const START_CONTINUES = 3;

/** 1000 for a dead-on, ~800 at 10ms, ~450 at 25ms, ~200 at 50ms, ~70 at 100ms. */
export function pointsFor(ms: number): number {
  return Math.round(1000 / (1 + Math.pow(Math.max(0, ms) / 22, 1.7)));
}

// CPU accuracy by level: sd = spread in ms, choke = chance of a big blunder
const BASE = [
  { sd: 80, bias: 15, choke: 0.1, foul: 0.03 },
  { sd: 58, bias: 10, choke: 0.08, foul: 0.02 },
  { sd: 26, bias: 5, choke: 0.06, foul: 0.01 },
  { sd: 11, bias: 0, choke: 0.1, foul: 0.01 },
  { sd: 5, bias: 0, choke: 0.02, foul: 0 },
];

const TAUNTS = [
  'I BENCH PRESS FOR FUN. AND FOR TAXES.', "YOU'RE GONNA NEED A BIGGER PROTEIN SHAKE.", 'MY TRAPS HAVE TRAPS.',
  'I DO NOT SKIP LEG DAY. I SKIP REST DAYS.', 'PREPARE TO GET FLEXED ON.', 'I EAT CHICKEN FOR BREAKFAST. RAW. JOKING. MOSTLY.',
  'MY REFLEXES ARE OILED. SO IS MY BODY.', 'I TRAINED FOR THIS IN A MONTAGE.', 'YOUR TIMING IS AS WEAK AS YOUR CALVES.',
  'TAP THIS, NERD.', 'I WILL PILEDRIVE YOUR FACE.', 'FEEL THE BURN. THE TIMING BURN.',
];
const BOSS_NICKS = ['THE MOUNTAIN', 'OMEGA BEEF', 'COLOSSUS', 'GIGAFLEX', 'THE PINNACLE', 'TITANUS', 'APEX PREDATOR', 'THE ABSOLUTE'];
const BOSS_TAUNTS = ['I AM THE FINAL REP.', 'NOBODY HAS EVER SEEN ME BLINK.', 'MY BICEPS HAVE THEIR OWN WEATHER.', 'YOU CLIMBED ALL THIS WAY TO LOSE TO ME.'];

export interface Run {
  v: 1;
  level: number; // 0..3 chosen difficulty
  seeds: number[]; // 9 opponents
  bossSeed: number;
  bossNick: string;
  stage: number; // 0..9, current opponent
  base: number; // closeness points from won rounds in won matches
  flawless: number;
  continues: number; // remaining
  deadOns: number;
  roundsWon: number;
}

const RUN_KEY = 'deadon.run.v1';

export function newRun(level: number): Run {
  const seeds: number[] = [];
  const nicks = new Set<string>([makeFighter(settings.p1Seed).nick]); // never fight your own name
  while (seeds.length < STAGES - 1) {
    const s = randSeed();
    const n = makeFighter(s).nick;
    if (nicks.has(n)) continue;
    nicks.add(n);
    seeds.push(s);
  }
  const r = mulberry32(randSeed());
  return {
    v: 1, level, seeds, bossSeed: randSeed(), bossNick: pick(r, BOSS_NICKS), stage: 0,
    base: 0, flawless: 0, continues: START_CONTINUES, deadOns: 0, roundsWon: 0,
  };
}

export function loadRun(): Run | null {
  try {
    const raw = localStorage.getItem(RUN_KEY);
    if (!raw) return null;
    const r = JSON.parse(raw) as Run;
    // runs saved under an older ladder length can't be resumed
    return r && r.v === 1 && Array.isArray(r.seeds) && r.seeds.length === STAGES - 1 ? r : null;
  } catch {
    return null;
  }
}
export function saveRun(r: Run | null) {
  try {
    if (r) localStorage.setItem(RUN_KEY, JSON.stringify(r));
    else localStorage.removeItem(RUN_KEY);
  } catch {
    /* ignore */
  }
}

export interface ScoreParts {
  base: number;
  flawless: number;
  penalty: number;
  mult: number;
  total: number;
}
export function scoreParts(run: Run): ScoreParts {
  const flawless = run.flawless * FLAWLESS_BONUS;
  const penalty = (START_CONTINUES - run.continues) * CONTINUE_COST;
  const mult = MULT[run.level];
  const total = Math.max(0, Math.round((run.base + flawless - penalty) * mult));
  return { base: run.base, flawless, penalty, mult, total };
}

export const isBossStage = (run: Run) => run.stage === STAGES - 1;

export function opponentFighter(run: Run, stage: number): Fighter {
  if (stage === STAGES - 1) {
    return makeFighter(run.bossSeed, {
      nick: run.bossNick,
      name: 'UNDISPUTED CHAMPION',
      look: { bulk: 1.3, belt: true, headband: '#ffc400', boots: '#ffc400' },
    });
  }
  return makeFighter(run.seeds[stage]);
}

export function opponentProfile(run: Run, stage: number, f: Fighter): AIProfile {
  const boss = stage === STAGES - 1;
  const lv = boss ? run.level + 1 : run.level;
  const b = BASE[lv];
  // regular opponents start 30% sloppier and sharpen up to the base level by stage 9
  const ramp = boss ? 0.9 : 1.3 - (0.3 * stage) / (STAGES - 2);
  const r = mulberry32(boss ? run.bossSeed : run.seeds[stage]);
  return {
    nick: f.nick,
    name: f.name,
    level: lv,
    sd: b.sd * ramp,
    bias: b.bias * (r() < 0.5 ? -1 : 1),
    choke: b.choke * (boss ? 0.8 : ramp),
    chokeSign: 0,
    foul: b.foul,
    taunt: pick(r, boss ? BOSS_TAUNTS : TAUNTS),
  };
}

// ---------------- local leaderboard ----------------
// Entry shape is what the online (Firebase) board will store too.
export interface Entry {
  name: string; // 3 initials
  score: number;
  level: number;
  stage: number; // stages cleared (10 = champion)
  deadOns: number;
  at: number; // epoch ms
}

const BOARD_KEY = 'deadon.board.v1';
const INIT_KEY = 'deadon.initials';

export function loadBoard(): Entry[] {
  try {
    const raw = localStorage.getItem(BOARD_KEY);
    return raw ? (JSON.parse(raw) as Entry[]) : [];
  } catch {
    return [];
  }
}

export function qualifies(score: number): boolean {
  if (score <= 0) return false;
  const b = loadBoard();
  return b.length < 10 || score > b[9].score;
}

/** Adds an entry, returns its rank index (0-based) in the top 10, or -1. */
export function addEntry(e: Entry): number {
  const b = loadBoard();
  b.push(e);
  b.sort((x, y) => y.score - x.score || x.at - y.at);
  const kept = b.slice(0, 50);
  try {
    localStorage.setItem(BOARD_KEY, JSON.stringify(kept));
    localStorage.setItem(INIT_KEY, e.name);
  } catch {
    /* ignore */
  }
  const i = kept.indexOf(e);
  return i < 10 ? i : -1;
}

export function lastInitials(): string {
  try {
    return localStorage.getItem(INIT_KEY) || 'AAA';
  } catch {
    return 'AAA';
  }
}

export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
