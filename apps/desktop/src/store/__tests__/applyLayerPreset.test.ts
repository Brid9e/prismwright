import { describe, it, expect, beforeEach, vi } from "vitest"

vi.mock("../../tauri/pack-fs", () => ({
  packFs: {
    ensureDir: vi.fn(async () => {}),
    writeTextAtomic: vi.fn(async () => {}),
    writeBytesAtomic: vi.fn(async () => {}),
    readText: vi.fn(async () => ""),
    readFileBytes: vi.fn(async () => new ArrayBuffer(0)),
    copyAsset: vi.fn(async () => ""),
    moveToTrash: vi.fn(async () => "token"),
    restoreFromTrash: vi.fn(async () => {}),
    purgeTrash: vi.fn(async () => {}),
    pathExists: vi.fn(async () => true),
    isPackDir: vi.fn(async () => true),
    pickDirectory: vi.fn(async () => null),
    pickFile: vi.fn(async () => null),
    readAssetBytes: vi.fn(async () => new ArrayBuffer(0)),
  },
}))

import { matchLayerPreset } from "@prismwright/renderer/v1"
import type { EffectKind } from "@prismwright/schema"
import { findCard, usePackStore, type FaceRef, type EffectTarget } from "../packStore"

async function setup() {
  await usePackStore.getState().newPack("P", "/tmp/p")
  const cardId = usePackStore.getState().addCard(false)!
  const ref: FaceRef = { kind: "card", cardId }
  const layerId = findCard(usePackStore.getState().pack, cardId)!.layers[0].id
  return { ref, cardId, layerId }
}

function target(layerId: string): EffectTarget {
  return { scope: "layer", layerId }
}

function layerOf(ref: FaceRef, cardId: string) {
  return findCard(usePackStore.getState().pack, cardId)!.layers[0]
}

describe("packStore.applyLayerPreset", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    usePackStore.setState(usePackStore.getInitialState(), true)
  })

  it("把配方写进目标层：效果种类/参数、混合模式、不透明度，一次撤销", async () => {
    const { ref, cardId, layerId } = await setup()
    const before = layerOf(ref, cardId)

    usePackStore.getState().applyLayerPreset(ref, layerId, "gold")

    const layer = layerOf(ref, cardId)
    expect(matchLayerPreset(layer)).toBe("gold")
    expect(layer.blend).toBe("hard-light")
    expect(layer.opacity).toBe(1)
    expect(layer.holoAlpha).toBe(1)
    expect(layer.effects.map((e) => e.kind).sort()).toEqual(
      ["gloss", "gradient", "holoGrid", "moire"].sort(),
    )
    expect(layer.effects.find((e) => e.kind === "gradient")?.id).not.toBe(
      before.effects.find((e) => e.kind === "gradient")?.id,
    )

    usePackStore.getState().undo()
    expect(layerOf(ref, cardId)).toEqual(before)
  })

  it("替换被覆盖的 kind、保留其它 kind（image / mask）与其它层", async () => {
    const { ref, cardId, layerId } = await setup()
    // 另建一张卡，确认只动目标层所在卡
    const otherId = usePackStore.getState().addCard(false)!
    const otherBefore = structuredClone(findCard(usePackStore.getState().pack, otherId))

    const t = target(layerId)
    usePackStore.getState().addEffect(ref, t, "gradient")
    usePackStore.getState().addEffect(ref, t, "gloss")
    usePackStore.getState().addEffect(ref, t, "imageMask")
    usePackStore.getState().addEffect(ref, t, "image")
    // 未配置的 imageMask/image 参数是空路径（合法中间态）
    const beforeImageMaskId = layerOf(ref, cardId).effects.find((e) => e.kind === "imageMask")!.id
    const beforeImageId = layerOf(ref, cardId).effects.find((e) => e.kind === "image")!.id

    usePackStore.getState().applyLayerPreset(ref, layerId, "npr")

    const layer = layerOf(ref, cardId)
    expect(matchLayerPreset(layer)).toBe("npr")
    // image / imageMask 原对象保序保留
    expect(layer.effects.find((e) => e.kind === "imageMask")?.id).toBe(beforeImageMaskId)
    expect(layer.effects.find((e) => e.kind === "image")?.id).toBe(beforeImageId)
    // 旧 gradient/gloss 被替换：种类数量按配方
    expect(layer.effects.filter((e) => e.kind === "gradient")).toHaveLength(1)
    expect(layer.effects.filter((e) => e.kind === "gloss")).toHaveLength(1)
    // 另一张卡没变
    expect(findCard(usePackStore.getState().pack, otherId)).toEqual(otherBefore)
  })

  it("锁定层：拒绝应用、不写历史", async () => {
    const { ref, cardId, layerId } = await setup()
    usePackStore.getState().setLayerLocked(ref, layerId, true)
    const before = layerOf(ref, cardId)
    const pastBefore = usePackStore.getState().past.length

    usePackStore.getState().applyLayerPreset(ref, layerId, "holo")

    expect(layerOf(ref, cardId)).toEqual(before)
    expect(usePackStore.getState().past.length).toBe(pastBefore)
  })

  it("不存在的图层：静默无操作、不写历史", async () => {
    const { ref } = await setup()
    const pastBefore = usePackStore.getState().past.length
    usePackStore.getState().applyLayerPreset(ref, "missing", "holo")
    expect(usePackStore.getState().past.length).toBe(pastBefore)
  })

  it("重复点预设不会累积多余效果（每次重建被覆盖 kind）", async () => {
    const { ref, cardId, layerId } = await setup()
    usePackStore.getState().applyLayerPreset(ref, layerId, "holo")
    usePackStore.getState().applyLayerPreset(ref, layerId, "holo")
    usePackStore.getState().applyLayerPreset(ref, layerId, "prism")

    const layer = layerOf(ref, cardId)
    expect(matchLayerPreset(layer)).toBe("prism")
    const kinds: EffectKind[] = layer.effects.map((e) => e.kind)
    expect(kinds.filter((k) => k === "gradient")).toHaveLength(1)
    expect(kinds.filter((k) => k === "holoGrid").length).toBeLessThanOrEqual(1)
    expect(kinds.filter((k) => k === "moire").length).toBeLessThanOrEqual(1)
    expect(kinds.filter((k) => k === "gloss").length).toBeLessThanOrEqual(2)
  })
})
