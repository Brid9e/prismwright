import { describe, it, expect } from "vitest"
import { CURRENT_SCHEMA_VERSION, LayerSchema } from "../index"

describe("Layer 视差 / 距离字段", () => {
  it("默认 0（旧数据解析后画面不变）", () => {
    const layer = LayerSchema.parse({ id: "l1" })
    expect(layer.parallax).toBe(0)
    expect(layer.distance).toBe(0)
  })

  it("接受 −1..1 的边界与中间值", () => {
    expect(LayerSchema.parse({ id: "l1", parallax: -1, distance: 1 }).parallax).toBe(-1)
    expect(LayerSchema.parse({ id: "l1", parallax: 1, distance: -1 }).distance).toBe(-1)
    expect(LayerSchema.parse({ id: "l1", parallax: 0.45, distance: -0.3 }).distance).toBe(-0.3)
  })

  it("拒绝越界", () => {
    expect(() => LayerSchema.parse({ id: "l1", parallax: 1.01 })).toThrow()
    expect(() => LayerSchema.parse({ id: "l1", parallax: -1.01 })).toThrow()
    expect(() => LayerSchema.parse({ id: "l1", distance: 1.5 })).toThrow()
  })

  it("不升 schemaVersion", () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(10)
  })
})
