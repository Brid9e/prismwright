/**
 * WebM 原生编码的纯逻辑：CRF → 码率映射。
 *
 * 编码本身依赖 WebCodecs，无法在 node 环境跑；这里只钉住码率估算的单调性与边界，
 * 避免 CRF 滑杆动一下码率反而变大之类的低级错误。
 */
import { describe, expect, it } from "vitest"
import { webmBitrate } from "../native-webm"

describe("webmBitrate", () => {
  const args = [720, 1008, 24] as const

  it("CRF 越小码率越高", () => {
    const low = webmBitrate(...args, 10)
    const mid = webmBitrate(...args, 30)
    const high = webmBitrate(...args, 50)
    expect(low).toBeGreaterThan(mid)
    expect(mid).toBeGreaterThan(high)
  })

  it("CRF 越界按 0–63 夹取", () => {
    expect(webmBitrate(...args, -10)).toBe(webmBitrate(...args, 0))
    expect(webmBitrate(...args, 99)).toBe(webmBitrate(...args, 63))
  })

  it("码率有下限，不会算出 0", () => {
    expect(webmBitrate(64, 64, 10, 63)).toBeGreaterThanOrEqual(50_000)
  })

  it("默认 CRF 30 的 720 卡面大约 1–2 Mbps", () => {
    const bitrate = webmBitrate(...args, 30)
    expect(bitrate).toBeGreaterThan(1_000_000)
    expect(bitrate).toBeLessThan(2_000_000)
  })
})
