/**
 * 卡面模板的纯逻辑：类型、校验、序列化与身份字段构造。
 *
 * 不触盘、不碰 store——IO 编排在 `./templates.ts`。模板 = 一份 `CardFace`（七个视觉
 * 字段 + 图层树）加一点元数据；卡片的身份字段（卡名 / 备注 / 稀有度 / 编号 / ID）
 * 不属于模板，套用时由 {@link cardFromTemplate} 重新生成。
 */
import {
  CardFaceSchema,
  CardSchema,
  migrateCardFace,
  newId,
  type Card,
  type CardFace,
} from "@prismwright/schema"
import { remapAssetPaths } from "../bundle/importCard"

/** 模板文件里的格式标识。 */
export const TEMPLATE_FORMAT = "prismwright-template"

/** 模板格式版本（与 series schemaVersion 无关，只管模板外壳）。 */
export const TEMPLATE_VERSION = 1

/** 模板目录内的文件名。 */
export const TEMPLATE_FILE = "template.json"
export const TEMPLATE_THUMB = "thumb.png"

/** 应用数据目录下的模板根目录名。 */
export const TEMPLATE_DIR = "templates"

/** 模板名长度上限（trim 后）。 */
export const TEMPLATE_NAME_MAX = 60

/** 模板 id：同时是目录名，只允许 ASCII 字母数字与连字符，长度 1–64。 */
const TEMPLATE_ID_RE = /^[A-Za-z0-9-]{1,64}$/

/** 模板元数据。 */
export interface TemplateMeta {
  id: string
  name: string
  /** ISO 时间串；列表按它降序排列。 */
  createdAt: string
  /** 保存时的 schema 版本，仅作诊断与迁移依据。 */
  schemaVersion: number
}

/** 一个完整模板：元数据 + 卡面。 */
export interface CardTemplate {
  meta: TemplateMeta
  face: CardFace
}

/** id 是否合法（也是目录名安全校验）。 */
export function isTemplateId(id: string): boolean {
  return TEMPLATE_ID_RE.test(id)
}

/** 校验并归一模板名；空或超长抛错。 */
export function normalizeTemplateName(name: string): string {
  const trimmed = name.trim()
  if (trimmed.length === 0) throw new Error("模板名不能为空")
  if (trimmed.length > TEMPLATE_NAME_MAX) {
    throw new Error(`模板名不能超过 ${TEMPLATE_NAME_MAX} 个字符`)
  }
  return trimmed
}

/** 只留卡面视觉字段，深拷贝图层树（不共享引用）。 */
export function faceFromCard(card: Card): CardFace {
  return CardFaceSchema.parse({
    baseColor: card.baseColor,
    finish: card.finish,
    glassStrength: card.glassStrength,
    glassRoughness: card.glassRoughness,
    glassTint: card.glassTint,
    cornerRadius: card.cornerRadius,
    layers: structuredClone(card.layers),
  })
}

/** 组装落盘 JSON（不含 format 之外的壳字段）。 */
export function buildTemplateJson(meta: TemplateMeta, face: CardFace): unknown {
  return {
    format: TEMPLATE_FORMAT,
    version: TEMPLATE_VERSION,
    id: meta.id,
    name: meta.name,
    createdAt: meta.createdAt,
    schemaVersion: meta.schemaVersion,
    face,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

/**
 * 解析并校验一个模板 JSON；坏数据返回 `null`（不抛）。
 *
 * 卡面过 `migrateCardFace` + `CardFaceSchema`：模板跟随 schema 升级，旧模板能读。
 */
export function parseTemplate(raw: unknown): CardTemplate | null {
  try {
    if (!isRecord(raw)) return null
    if (raw.format !== TEMPLATE_FORMAT || raw.version !== TEMPLATE_VERSION) return null
    if (typeof raw.id !== "string" || !isTemplateId(raw.id)) return null
    if (typeof raw.name !== "string") return null
    const name = normalizeTemplateName(raw.name)
    if (typeof raw.createdAt !== "string" || raw.createdAt === "") return null
    if (typeof raw.schemaVersion !== "number") return null
    if (!isRecord(raw.face) || !Array.isArray(raw.face.layers)) return null
    // 与 `.card` 导入同一个入口：旧 face 迁移后再按当前 schema 校验。
    const face = CardFaceSchema.parse(migrateCardFace(raw.face))
    return {
      meta: {
        id: raw.id,
        name,
        createdAt: raw.createdAt,
        schemaVersion: raw.schemaVersion,
      },
      face,
    }
  } catch {
    return null
  }
}

/**
 * 把模板变成一张新卡：新 ID、编号 0（由 `importCard` 重排）、名称取模板名、
 * 备注空、稀有度 `common`。
 */
export function cardFromTemplate(tpl: CardTemplate): Card {
  return CardSchema.parse({
    ...structuredClone(tpl.face),
    id: newId(),
    num: 0,
    name: tpl.meta.name,
    notes: "",
    rarity: "common",
  })
}

/** 递归替换卡面内的素材路径（复用 `.card` 导入的同一实现）。 */
export function remapFaceAssets(face: CardFace, mapping: Map<string, string>): CardFace {
  return remapAssetPaths(face, mapping)
}
