import { describe, it, expect } from "vitest"
import {
  EffectSchema,
  GlossParamsSchema,
  GradientParamsSchema,
  HoloGridParamsSchema,
  LayerSchema,
  MoireParamsSchema,
  type Layer,
} from "@prismwright/schema"
import {
  LAYER_PRESETS,
  LAYER_PRESET_IDS,
  layerPresetPatch,
  matchLayerPreset,
  matchLayerPresetPalette,
} from "../effects/layer-presets"

/** 把某预设的完整配方装成一条图层（含临时效果 id）。 */
function layerOfPreset(id: (typeof LAYER_PRESET_IDS)[number]): Layer {
  const patch = layerPresetPatch(id)
  const effects: unknown[] = [
    { kind: "gradient", id: "g", enabled: true, params: patch.gradient },
  ]
  if (patch.holoGrid) effects.push({ kind: "holoGrid", id: "hg", enabled: true, params: patch.holoGrid })
  if (patch.moire) effects.push({ kind: "moire", id: "m", enabled: true, params: patch.moire })
  patch.gloss.forEach((p, i) => effects.push({ kind: "gloss", id: `gl-${i}`, enabled: true, params: p }))
  return LayerSchema.parse({ id: "l1", blend: patch.blend, opacity: patch.opacity, effects })
}

describe("图层全息预设配方", () => {
  it("9 个预设，id 与映射一一对应", () => {
    expect(LAYER_PRESET_IDS).toHaveLength(9)
    expect(Object.keys(LAYER_PRESETS).sort()).toEqual([...LAYER_PRESET_IDS].sort())
  })

  it("每个配方参数过 schema、在范围内、色标 ≤ 8", () => {
    for (const id of LAYER_PRESET_IDS) {
      const patch = layerPresetPatch(id)
      expect(GradientParamsSchema.parse(patch.gradient)).toEqual(patch.gradient)
      expect(patch.gradient.colors.length).toBeGreaterThanOrEqual(2)
      expect(patch.gradient.colors.length).toBeLessThanOrEqual(8)
      for (let i = 1; i < patch.gradient.colors.length; i++) {
        expect(patch.gradient.colors[i].at).toBeGreaterThan(patch.gradient.colors[i - 1].at)
      }
      if (patch.holoGrid) expect(HoloGridParamsSchema.parse(patch.holoGrid)).toEqual(patch.holoGrid)
      if (patch.moire) expect(MoireParamsSchema.parse(patch.moire)).toEqual(patch.moire)
      expect(patch.gloss.length).toBeLessThanOrEqual(2)
      for (const g of patch.gloss) expect(GlossParamsSchema.parse(g)).toEqual(g)
      expect(patch.opacity).toBeGreaterThanOrEqual(0)
      expect(patch.opacity).toBeLessThanOrEqual(1)
    }
  })

  it("每个预设的层都能被 matchLayerPreset 匹配回自己", () => {
    for (const id of LAYER_PRESET_IDS) {
      expect(matchLayerPreset(layerOfPreset(id))).toBe(id)
    }
  })

  it("改任一参数 / 混合模式 / 多一条覆盖 kind 的效果都会失配", () => {
    const base = layerOfPreset("holo")
    expect(matchLayerPreset(base)).toBe("holo")

    const changed = structuredClone(base)
    const gradient = changed.effects.find((e) => e.kind === "gradient")!
    if (gradient.kind === "gradient") gradient.params.count += 1
    expect(matchLayerPreset(changed)).toBeNull()

    const blended = LayerSchema.parse({ ...base, blend: "overlay" })
    expect(matchLayerPreset(blended)).toBeNull()

    const extraGloss = structuredClone(base)
    extraGloss.effects.push(
      EffectSchema.parse({ kind: "gloss", id: "extra", enabled: true, params: {} }),
    )
    expect(matchLayerPreset(extraGloss)).toBeNull()
  })

  it("无关 kind（image / mask 等）不影响匹配", () => {
    const layer = layerOfPreset("gold")
    layer.effects.push(
      EffectSchema.parse({ kind: "imageMask", id: "im", enabled: true, params: { path: "assets/a.png" } }),
    )
    expect(matchLayerPreset(layer)).toBe("gold")
  })

  it("调色板反查：只改颜色以外参数仍认得原预设", () => {
    const layer = layerOfPreset("rainbow")
    const gradient = layer.effects.find((e) => e.kind === "gradient")!
    if (gradient.kind === "gradient") gradient.params.count = 3
    expect(matchLayerPreset(layer)).toBeNull()
    expect(matchLayerPresetPalette(layer)).toBe("rainbow")
  })
})
