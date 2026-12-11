export type RNG = () => number;

/** Small fast seeded PRNG. Same seed => same challenge for both players. */
export function mulberry32(seed: number): RNG {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rr = (r: RNG, a: number, b: number) => a + (b - a) * r();
/** Inclusive integer range. */
export const ri = (r: RNG, a: number, b: number) => Math.floor(rr(r, a, b + 1));
export const pick = <T>(r: RNG, arr: readonly T[]): T => arr[Math.floor(r() * arr.length)];

export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const randSeed = () => (Math.random() * 4294967296) >>> 0;

export function gauss(r: RNG = Math.random): number {
  const u = Math.max(1e-9, r());
  const v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
