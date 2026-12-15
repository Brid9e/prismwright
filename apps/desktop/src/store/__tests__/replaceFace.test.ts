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

import { CardFaceSchema, createCard } from "@prismwright/schema"
import { usePackStore } from "../packStore"

/** 造一份带两层、其中一层有子层的新卡面。 */
function templateFace() {
  const template = createCard(1, "模板层")
  template.baseColor = "#112233"
  template.finish = "glass"
  template.glassStrength = 0.8
  template.cornerRadius = 0.2
  const child = createCard(2, "子层").layers[0]
  template.layers[0].children = [child]
  template.layers.push(createCard(3, "第二层").layers[0])
  return CardFaceSchema.parse(template)
}

describe("packStore.replaceCardFace", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    usePackStore.setState(usePackStore.getInitialState(), true)
  })

  it("替换视觉字段、保留身份字段，并整棵重编图层 ID", async () => {
    await usePackStore.getState().newPack("P", "/tmp/p")
    const id = usePackStore.getState().addCard(false)!
    usePackStore.getState().updateCard(id, { name: "星辰", notes: "备注", rarity: "rare" })
    const before = usePackStore.getState().pack!.cards[0]
    const face = templateFace()

    usePackStore.getState().replaceCardFace(id, face)

    const after = usePackStore.getState().pack!.cards[0]
    expect(after.id).toBe(before.id)
    expect(after.num).toBe(before.num)
    expect(after.name).toBe("星辰")
    expect(after.notes).toBe("备注")
    expect(after.rarity).toBe("rare")

    expect(after.baseColor).toBe("#112233")
    expect(after.finish).toBe("glass")
    expect(after.glassStrength).toBe(0.8)
    expect(after.cornerRadius).toBe(0.2)
    expect(after.layers).toHaveLength(2)
    expect(after.layers[0].name).toBe("模板层")
    expect(after.layers[0].children[0].name).toBe("子层")
    // 图层 ID 与模板不同（整棵重编，含子层）。
    expect(after.layers[0].id).not.toBe(face.layers[0].id)
    expect(after.layers[0].children[0].id).not.toBe(face.layers[0].children[0].id)
    expect(after.layers[1].id).not.toBe(face.layers[1].id)
  })

  it("一次撤销恢复旧卡面", async () => {
    await usePackStore.getState().newPack("P", "/tmp/p")
    const id = usePackStore.getState().addCard(false)!
    const oldLayerId = usePackStore.getState().pack!.cards[0].layers[0].id

    usePackStore.getState().replaceCardFace(id, templateFace())
    expect(usePackStore.getState().pack!.cards[0].layers[0].id).not.toBe(oldLayerId)

    usePackStore.getState().undo()

    const restored = usePackStore.getState().pack!.cards[0]
    expect(restored.layers[0].id).toBe(oldLayerId)
    expect(restored.baseColor).not.toBe("#112233")
  })

  it("卡不存在时安静无操作，不写历史", async () => {
    await usePackStore.getState().newPack("P", "/tmp/p")
    usePackStore.getState().addCard(false)
    const pastBefore = usePackStore.getState().past.length

    usePackStore.getState().replaceCardFace("missing", templateFace())

    expect(usePackStore.getState().past.length).toBe(pastBefore)
  })

  it("选中的旧图层在新卡面里不存在时清空选择", async () => {
    await usePackStore.getState().newPack("P", "/tmp/p")
    const id = usePackStore.getState().addCard(false)!
    const oldLayerId = usePackStore.getState().pack!.cards[0].layers[0].id
    usePackStore.getState().selectLayer(oldLayerId)
    expect(usePackStore.getState().selectedLayerId).toBe(oldLayerId)

    usePackStore.getState().replaceCardFace(id, templateFace())

    expect(usePackStore.getState().selectedLayerId).toBeNull()
    expect(usePackStore.getState().selectedLayerIds).toEqual([])
    expect(usePackStore.getState().selectedCardId).toBe(id)
  })

  it("隐藏款卡片同样可替换，身份字段保留", async () => {
    await usePackStore.getState().newPack("P", "/tmp/p")
    const id = usePackStore.getState().addCard(true)!
    usePackStore.getState().updateCard(id, { name: "隐藏卡" })

    usePackStore.getState().replaceCardFace(id, templateFace())

    const card = usePackStore.getState().pack!.hiddenCards[0]
    expect(card.name).toBe("隐藏卡")
    expect(card.layers).toHaveLength(2)
  })
})
