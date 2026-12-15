import { describe, it, expect, beforeEach, vi } from "vitest"

vi.mock("../../../tauri/pack-fs", () => ({
  packFs: {
    readFileBytes: vi.fn(async () => new ArrayBuffer(0)),
    copyAsset: vi.fn(async () => ""),
    moveToTrash: vi.fn(async () => "token"),
    pathExists: vi.fn(async () => true),
  },
}))

import { EffectSchema, createCard, createLayer, type CardFace } from "@prismwright/schema"
import { packFs } from "../../../tauri/pack-fs"
import { copyCardAssetsIntoPack } from "../copy-assets"

/** 造卡面：每个 `path` 放一个独立的图片图层（一个图层只解析第一张 image）。 */
function faceWithImages(paths: string[]): CardFace {
  const face = createCard(1, "图层 1")
  face.layers = paths.map((path, i) => {
    const layer = i === 0 ? face.layers[0] : createLayer(`图层 ${i + 1}`)
    layer.effects = [EffectSchema.parse({ kind: "image", id: `img-${i}`, params: { path } })]
    return layer
  })
  return face
}

function bytes(...values: number[]): ArrayBuffer {
  return new Uint8Array(values).buffer
}

describe("copyCardAssetsIntoPack", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(packFs.pathExists).mockResolvedValue(true)
    vi.mocked(packFs.copyAsset).mockResolvedValue("")
    vi.mocked(packFs.moveToTrash).mockResolvedValue("token")
  })

  it("目标没有同名文件时按原路径复制，映射为恒等", async () => {
    // 源目录都存在；目标系列内不存在。
    vi.mocked(packFs.pathExists).mockImplementation(async (p) => p.startsWith("/src"))

    const mapping = await copyCardAssetsIntoPack("/src", faceWithImages(["assets/a.png"]), "/pack")

    expect(mapping.get("assets/a.png")).toBe("assets/a.png")
    expect(vi.mocked(packFs.copyAsset)).toHaveBeenCalledWith(
      "/src/assets/a.png",
      "/pack",
      "assets/a.png",
    )
    expect(vi.mocked(packFs.readFileBytes)).not.toHaveBeenCalled()
  })

  it("目标同名且内容一致时复用既有文件，不再复制", async () => {
    vi.mocked(packFs.readFileBytes).mockResolvedValue(bytes(1, 2, 3))

    const mapping = await copyCardAssetsIntoPack("/src", faceWithImages(["assets/a.png"]), "/pack")

    expect(mapping.get("assets/a.png")).toBe("assets/a.png")
    expect(vi.mocked(packFs.copyAsset)).not.toHaveBeenCalled()
  })

  it("目标同名但内容不同时改存到 assets/imported 并返回新路径", async () => {
    vi.mocked(packFs.readFileBytes).mockImplementation(async (p) =>
      p.startsWith("/src") ? bytes(1) : bytes(2),
    )

    const mapping = await copyCardAssetsIntoPack("/src", faceWithImages(["assets/a.png"]), "/pack")

    const newRel = mapping.get("assets/a.png")
    expect(newRel).toMatch(/^assets\/imported\/[0-9a-f-]{36}-a\.png$/)
    expect(vi.mocked(packFs.copyAsset)).toHaveBeenCalledWith(
      "/src/assets/a.png",
      "/pack",
      newRel,
    )
  })

  it("源目录缺素材时先预检失败，不写任何文件", async () => {
    vi.mocked(packFs.pathExists).mockImplementation(async (p) => !p.startsWith("/src"))

    await expect(
      copyCardAssetsIntoPack("/src", faceWithImages(["assets/a.png"]), "/pack"),
    ).rejects.toThrow("缺少素材")
    expect(vi.mocked(packFs.copyAsset)).not.toHaveBeenCalled()
  })

  it("路径越界时拒绝，不读也不拷", async () => {
    await expect(
      copyCardAssetsIntoPack("/src", faceWithImages(["../secret.png"]), "/pack"),
    ).rejects.toThrow("素材路径不合法")
    expect(vi.mocked(packFs.pathExists)).not.toHaveBeenCalled()
    expect(vi.mocked(packFs.readFileBytes)).not.toHaveBeenCalled()
    expect(vi.mocked(packFs.copyAsset)).not.toHaveBeenCalled()
  })

  it("拷贝中途失败时把本次已写入的文件移入回收站", async () => {
    vi.mocked(packFs.pathExists).mockImplementation(async (p) => p.startsWith("/src"))
    vi.mocked(packFs.copyAsset).mockImplementation(async (_src, _root, rel) => {
      if (rel === "assets/b.png") throw new Error("disk full")
      return ""
    })

    await expect(
      copyCardAssetsIntoPack("/src", faceWithImages(["assets/a.png", "assets/b.png"]), "/pack"),
    ).rejects.toThrow("disk full")

    expect(vi.mocked(packFs.moveToTrash)).toHaveBeenCalledTimes(1)
    expect(vi.mocked(packFs.moveToTrash)).toHaveBeenCalledWith("/pack", "assets/a.png")
  })
})
