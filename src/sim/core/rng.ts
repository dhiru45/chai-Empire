/**
 * Deterministic, serializable random number generation.
 *
 * Every random draw in the simulation flows through a named stream whose
 * 32-bit state lives inside the World (see `world.rng`). Saving mid-day and
 * reloading therefore resumes the exact same sequence, and identical
 * seed + command history always replays to an identical World. Never use
 * Math.random() inside `src/sim/`.
 */

/** FNV-1a hash — stable way to derive stream seeds from labels. */
export function hashLabel(label: string, basis = 0x811c9dc5): number {
  let h = basis >>> 0
  for (let i = 0; i < label.length; i++) {
    h ^= label.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** Derive the initial state for a named stream from the save seed. */
export function seedStream(saveSeed: number, stream: string): number {
  // Mix the seed into the label hash so different saves diverge on every stream.
  return hashLabel(`${stream}#${saveSeed >>> 0}`) || 0x9e3779b9
}

/**
 * mulberry32 — small, fast, passes gjrand/practrand smoke levels; more than
 * enough statistical quality for gameplay. State is a single uint32, which
 * keeps saves tiny and diffs readable.
 */
export class Rng {
  private s: number

  constructor(state: number) {
    this.s = state >>> 0
  }

  /** Current stream state — write this back into the World after drawing. */
  get state(): number {
    return this.s
  }

  /** Uniform float in [0, 1). */
  float(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0
    let t = this.s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  /** Uniform integer in [min, max] inclusive. */
  int(min: number, max: number): number {
    if (max < min) throw new Error(`Rng.int: max ${max} < min ${min}`)
    return min + Math.floor(this.float() * (max - min + 1))
  }

  /** True with probability p. */
  chance(p: number): boolean {
    return this.float() < p
  }

  /** Uniform pick from a non-empty array. */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('Rng.pick: empty array')
    return items[this.int(0, items.length - 1)]!
  }
}
