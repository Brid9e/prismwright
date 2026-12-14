import { describe, it, expect, beforeEach, vi } from "vitest"

vi.mock("@tauri-apps/api/path", () => ({
  appDataDir: vi.fn(async () => "/data"),
}))

vi.mock("../../../tauri/pack-fs", () => ({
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

vi.mock("../../../tauri/template-fs", () => ({
  templateFs: {
    listIds: vi.fn(async () => []),
    remove: vi.fn(async () => {}),
  },
}))

import { appDataDir } from "@tauri-apps/api/path"
import { EffectSchema, createCard } from "@prismwright/schema"
import { usePackStore } from "../../../store/packStore"
import { packFs } from "../../../tauri/pack-fs"
import { templateFs } from "../../../tauri/template-fs"
import {
  TEMPLATE_FILE,
  TEMPLATE_THUMB,
  buildTemplateJson,
  faceFromCard,
  parseTemplate,
  type CardTemplate,
  type TemplateMeta,
} from "../template"
import {
  applyTemplateAsNewCard,
  applyTemplateToCard,
  deleteTemplate,
  listTemplates,
  renameTemplate,
  saveTemplateFromCard,
  templatesRoot,
} from "../templates"

const ROOT = "/data/templates"

const meta: TemplateMeta = {
  id: "tpl-1",
  name: "金色全息",
  createdAt: "2026-12-14T08:00:00.000Z",
  schemaVersion: 10,
}

/** 来源卡：一个图片图层，引用 `assets/a.png`。 */
function sampleCard() {
  const card = createCard(1, "图层 1")
  card.name = "星辰"
  card.notes = "备注"
  card.rarity = "rare"
  card.layers[0].effects = [
    EffectSchema.parse({ kind: "image", id: "img-1", params: { path: "assets/a.png" } }),
  ]
  return card
}

/** 模板卡面：一个图片图层。 */
function templateFace(path = "assets/a.png") {
  const card = createCard(1, "模板层")
  card.layers[0].effects = [
    EffectSchema.parse({ kind: "image", id: "timg", params: { path } }),
  ]
  return faceFromCard(card)
}

function template(path = "assets/a.png"): CardTemplate {
  return { meta, face: templateFace(path) }
}

/** 写进 template.json 的那次 writeTextAtomic 调用。 */
function templateWrite() {
  const call = vi.mocked(packFs.writeTextAtomic).mock.calls.find(([p]) => p.endsWith(TEMPLATE_FILE))
  if (!call) throw new Error("没有写 template.json")
  return call
}

async function openPack() {
  await usePackStore.getState().newPack("P", "/tmp/p")
}

/** 每个用例前恢复全部默认 mock：clearAllMocks 不清 mockImplementation，必须显式重设。 */
function resetMocks() {
  vi.clearAllMocks()
  vi.mocked(appDataDir).mockResolvedValue("/data")
  vi.mocked(templateFs.listIds).mockResolvedValue([])
  vi.mocked(templateFs.remove).mockResolvedValue(undefined)
  vi.mocked(packFs.pathExists).mockResolvedValue(true)
  vi.mocked(packFs.readFileBytes).mockResolvedValue(new ArrayBuffer(0))
  vi.mocked(packFs.copyAsset).mockResolvedValue("")
  vi.mocked(packFs.writeTextAtomic).mockResolvedValue(undefined)
  vi.mocked(packFs.ensureDir).mockResolvedValue(undefined)
  vi.mocked(packFs.moveToTrash).mockResolvedValue("token")
  vi.mocked(packFs.readText).mockResolvedValue("")
  usePackStore.setState(usePackStore.getInitialState(), true)
}

describe("templatesRoot", () => {
  beforeEach(resetMocks)

  it("无 Tauri 时返回 null", async () => {
    vi.mocked(appDataDir).mockRejectedValue(new Error("no tauri"))
    expect(await templatesRoot()).toBeNull()
    expect(await listTemplates()).toEqual([])
    await expect(saveTemplateFromCard(sampleCard(), "x")).rejects.toThrow("无法访问应用数据目录")
  })
})

describe("listTemplates", () => {
  beforeEach(resetMocks)

  it("按 createdAt 降序返回合法模板，坏条目跳过", async () => {
    const newer: TemplateMeta = { ...meta, id: "tpl-2", name: "新", createdAt: "2026-12-15T00:00:00.000Z" }
    vi.mocked(templateFs.listIds).mockResolvedValue(["tpl-2", "tpl-1", "bad"])
    vi.mocked(packFs.readText).mockImplementation(async (p) => {
      if (p.endsWith("tpl-2/template.json")) {
        return JSON.stringify(buildTemplateJson(newer, templateFace()))
      }
      if (p.endsWith("tpl-1/template.json")) {
        return JSON.stringify(buildTemplateJson(meta, templateFace()))
      }
      throw new Error("坏文件")
    })

    const list = await listTemplates()
    expect(list.map((t) => t.meta.id)).toEqual(["tpl-2", "tpl-1"])
  })

  it("目录名与内容 id 不一致的模板被跳过", async () => {
    vi.mocked(templateFs.listIds).mockResolvedValue(["tpl-1"])
    vi.mocked(packFs.readText).mockResolvedValue(
      JSON.stringify(buildTemplateJson({ ...meta, id: "other" }, templateFace())),
    )
    expect(await listTemplates()).toEqual([])
  })
})

describe("saveTemplateFromCard", () => {
  beforeEach(resetMocks)

  it("写 template.json、拷素材，并拷缩略图", async () => {
    await openPack()
    const card = sampleCard()

    const tpl = await saveTemplateFromCard(card, "  金色  ")
    const dir = `${ROOT}/${tpl.meta.id}`
    expect(tpl.meta.name).toBe("金色")
    expect(vi.mocked(packFs.ensureDir)).toHaveBeenCalledWith(dir)
    expect(vi.mocked(packFs.copyAsset)).toHaveBeenCalledWith("/tmp/p/assets/a.png", dir, "assets/a.png")
    expect(vi.mocked(packFs.copyAsset)).toHaveBeenCalledWith(
      `/tmp/p/.previews/${card.id}.png`,
      dir,
      TEMPLATE_THUMB,
    )

    const parsed = parseTemplate(JSON.parse(templateWrite()[1]))
    expect(parsed).not.toBeNull()
    expect(parsed!.meta.name).toBe("金色")
    expect(parsed!.face).toEqual(faceFromCard(card))
  })

  it("素材源缺失时跳过拷贝，模板照存", async () => {
    await openPack()
    vi.mocked(packFs.pathExists).mockImplementation(async (p) => !p.includes("/assets/a.png"))

    await saveTemplateFromCard(sampleCard(), "缺图")

    expect(vi.mocked(packFs.copyAsset)).not.toHaveBeenCalledWith(
      "/tmp/p/assets/a.png",
      expect.anything(),
      "assets/a.png",
    )
    expect(parseTemplate(JSON.parse(templateWrite()[1]))).not.toBeNull()
  })

  it("没有缩略图时只跳缩略图", async () => {
    await openPack()
    vi.mocked(packFs.pathExists).mockImplementation(async (p) => !p.includes(".previews"))

    await saveTemplateFromCard(sampleCard(), "无缩略图")

    expect(vi.mocked(packFs.copyAsset)).toHaveBeenCalledTimes(1)
    expect(vi.mocked(packFs.copyAsset)).toHaveBeenCalledWith(
      "/tmp/p/assets/a.png",
      expect.anything(),
      "assets/a.png",
    )
  })

  it("名称为空或超长时抛错", async () => {
    await openPack()
    // newPack 自身会 ensureDir 建 assets；这里只关心保存模板有没有建目录。
    vi.mocked(packFs.ensureDir).mockClear()
    await expect(saveTemplateFromCard(sampleCard(), "   ")).rejects.toThrow()
    await expect(saveTemplateFromCard(sampleCard(), "a".repeat(61))).rejects.toThrow()
    expect(vi.mocked(packFs.ensureDir)).not.toHaveBeenCalled()
  })

  it("写入失败时删除半成品目录并抛出", async () => {
    await openPack()
    vi.mocked(packFs.writeTextAtomic).mockImplementation(async (p) => {
      if (p.endsWith(TEMPLATE_FILE)) throw new Error("disk full")
    })

    await expect(saveTemplateFromCard(sampleCard(), "失败")).rejects.toThrow("disk full")

    const calls = vi.mocked(packFs.ensureDir).mock.calls
    const dir = calls[calls.length - 1][0]
    const id = dir.split("/").pop()
    expect(vi.mocked(templateFs.remove)).toHaveBeenCalledWith(id)
  })
})

describe("renameTemplate / deleteTemplate", () => {
  beforeEach(resetMocks)

  it("重命名只改 name，保留其它元数据与 face", async () => {
    const face = templateFace()
    vi.mocked(packFs.readText).mockResolvedValue(JSON.stringify(buildTemplateJson(meta, face)))

    await renameTemplate(meta.id, "  新名字  ")

    const parsed = parseTemplate(JSON.parse(templateWrite()[1]))
    expect(parsed!.meta).toEqual({ ...meta, name: "新名字" })
    expect(parsed!.face).toEqual(face)
  })

  it("重命名拒绝非法 id / 空名", async () => {
    await expect(renameTemplate("../x", "名字")).rejects.toThrow()
    await expect(renameTemplate(meta.id, " ")).rejects.toThrow()
    expect(vi.mocked(packFs.writeTextAtomic)).not.toHaveBeenCalled()
  })

  it("删除走 templateFs，非法 id 不调用", async () => {
    await deleteTemplate("tpl-1")
    expect(vi.mocked(templateFs.remove)).toHaveBeenCalledWith("tpl-1")

    vi.mocked(templateFs.remove).mockClear()
    await expect(deleteTemplate("../x")).rejects.toThrow()
    expect(vi.mocked(templateFs.remove)).not.toHaveBeenCalled()
  })
})

describe("applyTemplateAsNewCard", () => {
  beforeEach(resetMocks)

  it("拷素材、追加到隐藏款、身份为新卡且图层 ID 重编", async () => {
    await openPack()
    vi.mocked(packFs.pathExists).mockImplementation(async (p) => p.startsWith(ROOT))

    const id = await applyTemplateAsNewCard(template(), true)

    const pack = usePackStore.getState().pack!
    expect(pack.cards).toHaveLength(0)
    expect(pack.hiddenCards).toHaveLength(1)
    const card = pack.hiddenCards[0]
    expect(card.id).toBe(id)
    expect(card.name).toBe(meta.name)
    expect(card.rarity).toBe("common")
    expect(card.notes).toBe("")
    expect(card.num).toBe(1)
    expect(card.layers[0].id).not.toBe(template().face.layers[0].id)
    expect(vi.mocked(packFs.copyAsset)).toHaveBeenCalledWith(
      `${ROOT}/tpl-1/assets/a.png`,
      "/tmp/p",
      "assets/a.png",
    )
  })

  it("同名素材内容不同时改存 assets/imported 并重映射", async () => {
    await openPack()
    vi.mocked(packFs.readFileBytes).mockImplementation(async (p) =>
      p.startsWith(ROOT) ? new Uint8Array([1]).buffer : new Uint8Array([2]).buffer,
    )

    await applyTemplateAsNewCard(template(), false)

    const card = usePackStore.getState().pack!.cards[0]
    const effect = card.layers[0].effects[0]
    expect(effect.kind).toBe("image")
    if (effect.kind === "image") {
      expect(effect.params.path).toMatch(/^assets\/imported\/[0-9a-f-]{36}-a\.png$/)
    }
    expect(vi.mocked(packFs.copyAsset)).toHaveBeenCalledWith(
      `${ROOT}/tpl-1/assets/a.png`,
      "/tmp/p",
      effect.kind === "image" ? effect.params.path : "",
    )
  })

  it("模板素材缺失时抛错，系列不变", async () => {
    await openPack()
    vi.mocked(packFs.pathExists).mockResolvedValue(false)

    await expect(applyTemplateAsNewCard(template(), false)).rejects.toThrow("缺少素材")
    expect(usePackStore.getState().pack!.cards).toHaveLength(0)
    expect(vi.mocked(packFs.copyAsset)).not.toHaveBeenCalled()
  })
})

describe("applyTemplateToCard", () => {
  beforeEach(resetMocks)

  it("保留身份、替换卡面、图层 ID 重编", async () => {
    await openPack()
    const id = usePackStore.getState().addCard(false)!
    usePackStore.getState().updateCard(id, { name: "我的卡", notes: "备注", rarity: "rare" })
    const oldLayerId = usePackStore.getState().pack!.cards[0].layers[0].id
    vi.mocked(packFs.pathExists).mockImplementation(async (p) => p.startsWith(ROOT))

    await applyTemplateToCard(template(), id)

    const card = usePackStore.getState().pack!.cards[0]
    expect(card.name).toBe("我的卡")
    expect(card.notes).toBe("备注")
    expect(card.rarity).toBe("rare")
    expect(card.num).toBe(1)
    expect(card.layers[0].name).toBe("模板层")
    expect(card.layers[0].id).not.toBe(oldLayerId)
    expect(card.layers[0].id).not.toBe(template().face.layers[0].id)
  })

  it("素材缺失时抛错，卡片不变", async () => {
    await openPack()
    const id = usePackStore.getState().addCard(false)!
    const oldLayerId = usePackStore.getState().pack!.cards[0].layers[0].id
    vi.mocked(packFs.pathExists).mockResolvedValue(false)

    await expect(applyTemplateToCard(template(), id)).rejects.toThrow("缺少素材")

    const card = usePackStore.getState().pack!.cards[0]
    expect(card.layers[0].id).toBe(oldLayerId)
    expect(vi.mocked(packFs.copyAsset)).not.toHaveBeenCalled()
  })
})
