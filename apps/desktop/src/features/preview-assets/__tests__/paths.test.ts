/**
 * 预览资产路径命名的行为测试。
 *
 * 这些是**约定**而非实现细节：`.previews/` 的位置决定了产物与系列同生命周期。
 */
import { describe, it, expect } from "vitest"
import { MANIFEST_REL, PREVIEW_DIR, previewPngRel } from "../paths"

describe("预览资产路径", () => {
  it("产物落在系列内的 .previews 隐藏目录", () => {
    expect(PREVIEW_DIR).toBe(".previews")
    expect(MANIFEST_REL).toBe(".previews/manifest.json")
  })

  it("PNG 以卡片 id 命名", () => {
    expect(previewPngRel("c1")).toBe(".previews/c1.png")
  })
})
