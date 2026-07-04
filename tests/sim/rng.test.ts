import { describe, expect, it } from 'vitest'
import { hashLabel, Rng, seedStream } from '../../src/sim/core/rng'

describe('Rng', () => {
  it('same state produces the same sequence', () => {
    const a = new Rng(seedStream(42, 'events'))
    const b = new Rng(seedStream(42, 'events'))
    for (let i = 0; i < 1000; i++) {
      expect(a.float()).toBe(b.float())
    }
    expect(a.state).toBe(b.state)
  })

  it('different streams from the same seed diverge', () => {
    const a = new Rng(seedStream(42, 'events'))
    const b = new Rng(seedStream(42, 'customers'))
    const seqA = Array.from({ length: 10 }, () => a.float())
    const seqB = Array.from({ length: 10 }, () => b.float())
    expect(seqA).not.toEqual(seqB)
  })

  it('different seeds diverge on the same stream', () => {
    const a = new Rng(seedStream(1, 'events'))
    const b = new Rng(seedStream(2, 'events'))
    expect(a.float()).not.toBe(b.float())
  })

  it('state round-trips through serialization (save mid-stream)', () => {
    const a = new Rng(seedStream(7, 'market'))
    a.float()
    a.float()
    const resumed = new Rng(a.state) // as if saved and reloaded
    expect(resumed.float()).toBe(new Rng(a.state).float())
  })

  it('float() is uniform-ish and always in [0, 1)', () => {
    const r = new Rng(seedStream(123, 'time'))
    let sum = 0
    const n = 20_000
    for (let i = 0; i < n; i++) {
      const v = r.float()
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
      sum += v
    }
    expect(sum / n).toBeGreaterThan(0.48)
    expect(sum / n).toBeLessThan(0.52)
  })

  it('int() covers the full inclusive range', () => {
    const r = new Rng(seedStream(5, 'events'))
    const seen = new Set<number>()
    for (let i = 0; i < 1000; i++) seen.add(r.int(1, 6))
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('hashLabel is stable', () => {
    expect(hashLabel('chai')).toBe(hashLabel('chai'))
    expect(hashLabel('chai')).not.toBe(hashLabel('tea'))
  })
})
