/** Generator pseudo-aleator cu sămânță fixă: același seed dă aceleași date de fiecare dată. */
export function createRandom(seed = 20260710) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    /** Valoare ± procent, ex: around(100, 0.1) → 90…110. */
    around: (value: number, spread: number) => value * (1 + (next() * 2 - 1) * spread),
    /** Împarte `total` aleator în `parts` bucăți întregi (suma rămâne exactă). */
    distribute(total: number, parts: number): number[] {
      const out = new Array<number>(parts).fill(0);
      for (let i = 0; i < total; i++) out[Math.floor(next() * parts)]! += 1;
      return out;
    },
  };
}
export type Random = ReturnType<typeof createRandom>;
