import { describe, it, expect } from "vitest"
import {
  BUILTIN_ASSETS,
  builtinAssetPath,
  builtinAssetSvg,
  builtinAssetsByCategory,
  builtinMaskAssetPath,
  findBuiltinAsset,
  isBuiltinAsset,
  isBuiltinMaskAssetPath,
} from "../builtin-assets/registry"

describe("内置图案素材注册表", () => {
  it("id 唯一、labelKey 在 builtinAssets 命名空间、分类合法", () => {
    const ids = BUILTIN_ASSETS.map((a) => a.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const asset of BUILTIN_ASSETS) {
      expect(asset.id).toMatch(/^[a-z0-9-]+$/)
      expect(asset.labelKey).toMatch(/^builtinAssets\.[A-Za-z0-9]+$/)
      expect(["frame", "pattern"]).toContain(asset.category)
    }
  })

  it("只有一套素材（边框 + 花纹），不再有独立的蒙版素材", () => {
    expect(builtinAssetsByCategory("frame").length).toBeGreaterThanOrEqual(5)
    expect(builtinAssetsByCategory("pattern").length).toBeGreaterThanOrEqual(8)
    expect(BUILTIN_ASSETS.some((a) => a.id.startsWith("mask-"))).toBe(false)
  })

  it("每个素材都能按 builtin: 路径查到，SVG 结构完整", () => {
    for (const asset of BUILTIN_ASSETS) {
      const path = builtinAssetPath(asset.id)
      expect(path).toBe(`builtin:${asset.id}`)
      expect(isBuiltinAsset(path)).toBe(true)
      expect(isBuiltinMaskAssetPath(path)).toBe(false)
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

  it("image 版本是透明底（无整幅底色）", () => {
    for (const asset of BUILTIN_ASSETS) {
      expect(asset.svg).not.toContain('<rect width="500" height="700"')
    }
  })

  it("蒙版复用同一套素材：builtin:mask/<id> 返回白底纯黑版本", () => {
    for (const asset of BUILTIN_ASSETS) {
      const maskPath = builtinMaskAssetPath(asset.id)
      expect(maskPath).toBe(`builtin:mask/${asset.id}`)
      expect(isBuiltinAsset(maskPath)).toBe(true)
      expect(isBuiltinMaskAssetPath(maskPath)).toBe(true)
      expect(findBuiltinAsset(maskPath)).toBe(asset)
      expect(builtinAssetSvg(maskPath)).toBe(asset.maskSvg)

      expect(asset.maskSvg.startsWith("<svg")).toBe(true)
      expect(asset.maskSvg).toContain('viewBox="0 0 500 700"')
      expect(asset.maskSvg).toContain('<rect width="500" height="700" fill="#ffffff"/>')
      expect(asset.maskSvg).toContain("#000000")
      // 不再残留彩色填充 / 描边或渐变引用（整幅白底由上面单独垫入，其余只能有纯黑）
      expect(asset.maskSvg).not.toMatch(/(fill|stroke)="url\(/)
      const art = asset.maskSvg.replace('<rect width="500" height="700" fill="#ffffff"/>', "")
      const paints = [...art.matchAll(/(?:fill|stroke)="(#[0-9a-fA-F]{3,8})"/g)].map((m) =>
        m[1].toLowerCase(),
      )
      expect(paints.length).toBeGreaterThan(0)
      expect(paints.every((c) => c === "#000000")).toBe(true)
      expect(asset.maskSvg.endsWith("</svg>")).toBe(true)
    }
  })

  it("未知 id / 非内置路径返回 null", () => {
    expect(findBuiltinAsset("builtin:nope")).toBeNull()
    expect(findBuiltinAsset("builtin:mask/nope")).toBeNull()
    expect(findBuiltinAsset("assets/a.png")).toBeNull()
    expect(findBuiltinAsset("")).toBeNull()
    expect(builtinAssetSvg("builtin:nope")).toBeNull()
    expect(builtinAssetSvg("builtin:mask/nope")).toBeNull()
    expect(builtinAssetSvg("assets/a.png")).toBeNull()
  })
})
