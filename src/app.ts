import { randSeed } from './rng';

export interface Scene {
  enter?(now: number): void;
  exit?(): void;
  update(dt: number, now: number): void;
  draw(now: number): void;
  /** Drawn above particles and gore (UI that must stay readable/tappable). */
  drawTop?(now: number): void;
  /** x/y are game coords; key=true when it came from the keyboard. t = precise event time. */
  tap(x: number, y: number, t: number, key: boolean): void;
}

export interface Settings {
  overkill: boolean;
  ai: number; // 0 easy .. 3 brutal, 4 random
  bestOf: number;
  howTo: boolean;
  tips: boolean;
  sound: boolean;
  music: boolean;
  announcer: boolean;
  vibrate: boolean;
  p1Seed: number;
  p2Seed: number;
  p1Gender: 'any' | 'f' | 'm';
  p2Gender: 'any' | 'f' | 'm';
}

const KEY = 'deadon.settings.v1';

const defaults: Settings = {
  overkill: false,
  ai: 1,
  bestOf: 5,
  howTo: true,
  tips: true,
  sound: true,
  music: true,
  announcer: true,
  vibrate: true,
  p1Seed: randSeed(),
  p2Seed: randSeed(),
  p1Gender: 'any',
  p2Gender: 'any',
};

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...defaults, ...JSON.parse(raw) };
  } catch {
    /* storage unavailable */
  }
  return { ...defaults };
}

export const settings: Settings = load();

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}
save();

let current: Scene | null = null;
export function setScene(s: Scene) {
  current?.exit?.();
  current = s;
  s.enter?.(performance.now());
}
export const getScene = () => current;

export function vibrate(ms: number | number[]) {
  if (!settings.vibrate) return;
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* unsupported */
  }
}

export const isTouch = () => matchMedia('(pointer: coarse)').matches;
