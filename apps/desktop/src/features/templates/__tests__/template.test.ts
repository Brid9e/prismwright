import { describe, it, expect } from "vitest"
import { EffectSchema, createCard } from "@prismwright/schema"
import {
  TEMPLATE_FORMAT,
  TEMPLATE_VERSION,
  buildTemplateJson,
  cardFromTemplate,
  faceFromCard,
  isTemplateId,
  normalizeTemplateName,
  parseTemplate,
  remapFaceAssets,
  type CardTemplate,
} from "../template"

const meta = {
  id: "3f1c0f0e-3b8c-4d1f-9d0a-2b7f5e6c8a11",
  name: "金色全息",
  createdAt: "2026-12-14T08:00:00.000Z",
  schemaVersion: 10,
}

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

describe("faceFromCard", () => {
  it("只保留卡面视觉字段，不含身份字段", () => {
    const face = faceFromCard(sampleCard())
    expect(Object.keys(face).sort()).toEqual(
      ["baseColor", "cornerRadius", "finish", "glassRoughness", "glassStrength", "glassTint", "layers"].sort(),
    )
    expect(face).not.toHaveProperty("name")
    expect(face).not.toHaveProperty("rarity")
    expect(face).not.toHaveProperty("id")
    expect(face).not.toHaveProperty("num")
  })

  it("图层树是深拷贝：改模板不影响原卡", () => {
    const card = sampleCard()
    const face = faceFromCard(card)
    face.layers[0].name = "改名"
    expect(card.layers[0].name).toBe("图层 1")
  })
})

describe("parseTemplate / buildTemplateJson", () => {
  it("build 后 parse 回读一致", () => {
    const face = faceFromCard(sampleCard())
    const raw = buildTemplateJson(meta, face)
    const tpl = parseTemplate(raw)
    expect(tpl).not.toBeNull()
    expect(tpl!.meta).toEqual(meta)
    expect(tpl!.face).toEqual(face)
  })

  it("格式 / 版本 / 缺字段 / id 非法都返回 null", () => {
    const face = faceFromCard(sampleCard())
    const raw = buildTemplateJson(meta, face) as Record<string, unknown>
    expect(parseTemplate({ ...raw, format: "other" })).toBeNull()
    expect(parseTemplate({ ...raw, version: 2 })).toBeNull()
    expect(parseTemplate({ ...raw, id: "../evil" })).toBeNull()
    expect(parseTemplate({ ...raw, name: "   " })).toBeNull()
    expect(parseTemplate({ ...raw, createdAt: "" })).toBeNull()
    expect(parseTemplate({ ...raw, face: { baseColor: "#000" } })).toBeNull()
    expect(parseTemplate(null)).toBeNull()
    expect(parseTemplate("x")).toBeNull()
  })

  it("旧 schema 的 face（调色板效果）读取时迁移为渐变", () => {
    const oldFace = {
      baseColor: "#101010",
      layers: [
        {
          id: "l1",
          name: "",
          effects: [
            { kind: "palette", id: "p1", enabled: true, params: { colors: ["#ff0000"], composite: "tint" } },
          ],
        },
      ],
    }
    const tpl = parseTemplate({
      format: TEMPLATE_FORMAT,
      version: TEMPLATE_VERSION,
      id: "old-1",
      name: "旧模板",
      createdAt: "2026-01-01T00:00:00.000Z",
      schemaVersion: 9,
      face: oldFace,
    })
    expect(tpl).not.toBeNull()
    const effect = tpl!.face.layers[0].effects[0]
    expect(effect.kind).toBe("gradient")
  })
})

describe("cardFromTemplate", () => {
  it("生成新身份：新 id、num 0、名称为模板名、备注空、稀有度 common", () => {
    const tpl: CardTemplate = { meta, face: faceFromCard(sampleCard()) }
    const card = cardFromTemplate(tpl)
    expect(card.id).not.toBe(meta.id)
    expect(card.num).toBe(0)
    expect(card.name).toBe(meta.name)
    expect(card.notes).toBe("")
    expect(card.rarity).toBe("common")
    expect(card.layers).toEqual(tpl.face.layers)
  })
})

describe("remapFaceAssets", () => {
  it("递归替换素材路径", () => {
    const face = faceFromCard(sampleCard())
    const out = remapFaceAssets(face, new Map([["assets/a.png", "assets/imported/x-a.png"]]))
    const effect = out.layers[0].effects[0]
    expect(effect.kind).toBe("image")
    if (effect.kind === "image") {
      expect(effect.params.path).toBe("assets/imported/x-a.png")
    }
  })
})

describe("名称与 id 校验", () => {
  it("isTemplateId 只接受 [A-Za-z0-9-]{1,64}", () => {
    expect(isTemplateId("abc-123")).toBe(true)
    expect(isTemplateId("../evil")).toBe(false)
    expect(isTemplateId("a/b")).toBe(false)
    expect(isTemplateId("")).toBe(false)
    expect(isTemplateId("a".repeat(65))).toBe(false)
  })

  it("normalizeTemplateName trim 后校验空与长度", () => {
    expect(normalizeTemplateName("  金色  ")).toBe("金色")
    expect(() => normalizeTemplateName("   ")).toThrow()
    expect(() => normalizeTemplateName("a".repeat(61))).toThrow()
  })
})
