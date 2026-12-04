import type { RngState } from './types';

/**
 * Seeded PRNG (mulberry32). The PRNG state lives in GameState, so the game is
 * deterministic and replayable (ADR-0003). Never use Math.random in core/ or ai/.
 *
 * All functions are pure: they return the value AND the next RNG state.
 */

export function createRng(seed: number): RngState {
  const s = seed >>> 0;
  return { seed: s, state: s };
}

/** Returns a float in [0, 1) and the next RNG state. */
export function nextFloat(rng: RngState): [number, RngState] {
  let t = (rng.state + 0x6d2b79f5) >>> 0;
  const nextState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [value, { seed: rng.seed, state: nextState }];
}

/** Returns an integer in [min, max] (both inclusive) and the next RNG state. */
export function nextInt(rng: RngState, min: number, max: number): [number, RngState] {
  const [f, next] = nextFloat(rng);
  return [min + Math.floor(f * (max - min + 1)), next];
}

/**
 * Convenience wrapper for code that draws many numbers in a row (e.g. map generation).
 * Read `.state` at the end and store it back into GameState.
 */
export class RngCursor {
  constructor(public state: RngState) {}

  float(): number {
    const [v, next] = nextFloat(this.state);
    this.state = next;
    return v;
  }

  int(min: number, max: number): number {
    const [v, next] = nextInt(this.state, min, max);
    this.state = next;
    return v;
  }
}
