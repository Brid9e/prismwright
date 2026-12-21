import { describe, it, expect } from "vitest"
import {
  BUILTIN_ASSETS,
  builtinAssetPath,
  builtinAssetSvg,
  builtinAssetsByCategory,
  findBuiltinAsset,
  isBuiltinAsset,
} from "../builtin-assets/registry"

describe("内置图案素材注册表", () => {
  it("id 唯一、labelKey 在 builtinAssets 命名空间、分类合法", () => {
    const ids = BUILTIN_ASSETS.map((a) => a.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const asset of BUILTIN_ASSETS) {
      expect(asset.id).toMatch(/^[a-z0-9-]+$/)
      expect(asset.labelKey).toMatch(/^builtinAssets\.[A-Za-z0-9]+$/)
      expect(["frame", "pattern", "mask"]).toContain(asset.category)
    }
  })

  it("各类都有足够数量的素材", () => {
    expect(builtinAssetsByCategory("frame").length).toBeGreaterThanOrEqual(5)
    expect(builtinAssetsByCategory("pattern").length).toBeGreaterThanOrEqual(8)
    expect(builtinAssetsByCategory("mask").length).toBeGreaterThanOrEqual(5)
  })

  it("每个素材都能按 builtin: 路径查到，SVG 结构完整", () => {
    for (const asset of BUILTIN_ASSETS) {
      const path = builtinAssetPath(asset.id)
      expect(path).toBe(`builtin:${asset.id}`)
      expect(isBuiltinAsset(path)).toBe(true)
      expect(findBuiltinAsset(path)).toBe(asset)
      expect(builtinAssetSvg(path)).toBe(asset.svg)
      expect(asset.svg.startsWith("<svg")).toBe(true)
      expect(asset.svg).toContain('xmlns="http://www.w3.org/2000/svg"')
      expect(asset.svg).toContain('viewBox="0 0 500 700"')
      expect(asset.svg).toContain('width="640"')
      expect(asset.svg).toContain('height="896"')
      expect(asset.svg.endsWith("</svg>")).toBe(true)
      expect(asset.svg.length).toBeGreaterThan(300)
      expect(asset.svg.length).toBeLessThan(120_000)
    }
  })

  it("image 类素材透明底（无整幅底色），mask 类素材白底黑饰", () => {
    for (const asset of BUILTIN_ASSETS) {
      if (asset.category === "mask") {
        expect(asset.svg).toContain('<rect width="500" height="700" fill="#ffffff"')
        expect(asset.svg).toContain("#000000")
      } else {
        expect(asset.svg).not.toContain('<rect width="500" height="700"')
      }
    }
  })

  it("未知 id / 非内置路径返回 null", () => {
    expect(findBuiltinAsset("builtin:nope")).toBeNull()
    expect(findBuiltinAsset("assets/a.png")).toBeNull()
    expect(findBuiltinAsset("")).toBeNull()
    expect(builtinAssetSvg("builtin:nope")).toBeNull()
    expect(builtinAssetSvg("assets/a.png")).toBeNull()
  })
})
