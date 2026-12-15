import { describe, it, expect } from "vitest"
import { EffectSchema } from "@prismwright/schema"
import { GLSL_COMMON } from "../shaders/common"
import { GLOSS_MAX } from "../effects/registry"
import { toEffectUniforms } from "../effects/uniforms"
import { EFFECT_REGISTRY } from "../effects/registry"

function gloss(params: Record<string, unknown> = {}) {
  return EffectSchema.parse({ kind: "gloss", id: "g", enabled: true, params })
}

describe("光泽闪点（sparkle）", () => {
  it("registry：gloss 字段含三项闪点滑块", () => {
    const keys = EFFECT_REGISTRY.gloss.fields.map((f) => f.key)
    expect(keys).toEqual(expect.arrayContaining(["sparkle", "sparkleDensity", "sparkleSize"]))
    expect(EFFECT_REGISTRY.gloss.fields.find((f) => f.key === "sparkle")?.min).toBe(0)
    expect(EFFECT_REGISTRY.gloss.fields.find((f) => f.key === "sparkle")?.max).toBe(1)
  })

  it("uniforms：逐条打包 uGlossSparkle*，未占用槽位补 0", () => {
    const u = toEffectUniforms(
      [gloss({ sparkle: 0.7, sparkleDensity: 0.2, sparkleSize: 1.5 }), gloss({})],
      [],
    )
    expect(u.uGlossSparkle).toHaveLength(GLOSS_MAX)
    expect(u.uGlossSparkle.slice(0, 2)).toEqual([0.7, 0])
    expect(u.uGlossSparkleDensity.slice(0, 2)).toEqual([0.2, 0.5])
    expect(u.uGlossSparkleSize.slice(0, 2)).toEqual([1.5, 1])
  })

  it("着色器：闪点 uniform 已声明，glossBands 里按强度门控叠加星点", () => {
    expect(GLSL_COMMON).toContain("uniform float uGlossSparkle[GLOSS_MAX];")
    expect(GLSL_COMMON).toContain("uniform float uGlossSparkleDensity[GLOSS_MAX];")
    expect(GLSL_COMMON).toContain("uniform float uGlossSparkleSize[GLOSS_MAX];")
    expect(GLSL_COMMON).toContain("uGlossSparkle[g]")
    // 强度 0 时整段跳过（旧画面不变）
    expect(GLSL_COMMON).toMatch(/float sp = uGlossSparkle\[g\];\s*if \(sp > 0\.0\)/)
  })
})
