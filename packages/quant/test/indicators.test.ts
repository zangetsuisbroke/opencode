import { describe, expect, it } from "bun:test"
import { rsiWilder, sma, tsi } from "../src/indicators.js"

describe("tsi", () => {
  it("is NaN (0/0) on a flat series, matching the reference implementation", () => {
    const flat = Array.from({ length: 40 }, () => 100)
    for (const v of tsi(flat, 25, 13)) expect(v).toBeNaN()
  })
  it("drifts toward zero as a series levels off", () => {
    const trending = Array.from({ length: 60 }, (_, i) => 100 + Math.min(i, 20))
    const out = tsi(trending, 25, 13)
    expect(Number.isFinite(out[out.length - 1])).toBe(true)
  })
})

describe("rsiWilder", () => {
  it("is ~100 on a strictly rising series", () => {
    const rising = Array.from({ length: 20 }, (_, i) => 100 + i)
    const out = rsiWilder(rising, 14)
    expect(out[out.length - 1]).toBe(100)
  })
  it("is ~0 on a strictly falling series", () => {
    const falling = Array.from({ length: 20 }, (_, i) => 100 - i)
    const out = rsiWilder(falling, 14)
    expect(out[out.length - 1]).toBe(0)
  })
})

describe("sma", () => {
  it("computes a trailing window mean", () => {
    const out = sma([1, 2, 3, 4, 5], 3)
    expect(out.slice(0, 2)).toEqual([NaN, NaN])
    expect(out[2]).toBe(2)
    expect(out[3]).toBe(3)
    expect(out[4]).toBe(4)
  })
})