import { describe, it, expect } from "vitest"
import {
  BlendModeSchema,
  CURRENT_SCHEMA_VERSION,
  GlossParamsSchema,
} from "../index"

describe("BlendModeSchema（图层混合模式补充）", () => {
  it("接受 6 个新混合模式与既有 5 个", () => {
    for (const mode of [
      "add",
      "normal",
      "screen",
      "multiply",
      "shadow",
      "overlay",
      "color-dodge",
      "hard-light",
      "soft-light",
      "exclusion",
      "lighten",
    ]) {
      expect(BlendModeSchema.parse(mode)).toBe(mode)
    }
  })

  it("拒绝未知混合模式", () => {
    expect(() => BlendModeSchema.parse("difference")).toThrow()
    expect(() => BlendModeSchema.parse("bogus")).toThrow()
  })
})

describe("GlossParamsSchema 闪点字段", () => {
  it("默认值：sparkle 0（旧画面不变）、density 0.5、size 1", () => {
    const g = GlossParamsSchema.parse({})
    expect(g.sparkle).toBe(0)
    expect(g.sparkleDensity).toBe(0.5)
    expect(g.sparkleSize).toBe(1)
  })

  it("接受合法范围、拒绝越界", () => {
    expect(GlossParamsSchema.parse({ sparkle: 1, sparkleDensity: 0, sparkleSize: 0.5 }).sparkle).toBe(1)
    expect(GlossParamsSchema.parse({ sparkle: 0, sparkleDensity: 1, sparkleSize: 2 }).sparkleSize).toBe(2)
    expect(() => GlossParamsSchema.parse({ sparkle: 2 })).toThrow()
    expect(() => GlossParamsSchema.parse({ sparkleDensity: -1 })).toThrow()
    expect(() => GlossParamsSchema.parse({ sparkleSize: 3 })).toThrow()
    expect(() => GlossParamsSchema.parse({ sparkleSize: 0.4 })).toThrow()
  })

  it("不升 schemaVersion", () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(10)
  })
})
