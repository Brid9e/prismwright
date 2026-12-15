/**
 * 卡面模板的存储与套用（IO 编排）。
 *
 * 模板落在应用数据目录的 `templates/<id>/`：`template.json` + 素材（保持卡面内相对
 * 路径）+ 可选 `thumb.png`。跨系列、重启后都在；与系列内数据完全独立。
 *
 * 套用分两条路：
 * - 从模板新建：素材拷进当前系列后走 `packStore.importCard`（追加、重编 ID、重排编号、
 *   选中新卡，可撤销）；
 * - 套用到已有卡：素材拷进当前系列后走 `packStore.replaceCardFace`（保留身份、替换卡面、
 *   可撤销）。
 *
 * 素材拷贝与 `.card` 导入共用 `copyCardAssetsIntoPack`（预检、按内容去重、失败回滚）。
 */
import { appDataDir } from "@tauri-apps/api/path"
import { CURRENT_SCHEMA_VERSION, collectFaceAssets, type Card } from "@prismwright/schema"
import { join } from "../../app/path"
import { usePackStore } from "../../store/packStore"
import { packFs } from "../../tauri/pack-fs"
import { templateFs } from "../../tauri/template-fs"
import { copyCardAssetsIntoPack } from "../bundle/copy-assets"
import { previewPngRel } from "../preview-assets/paths"
import {
  TEMPLATE_DIR,
  TEMPLATE_FILE,
  TEMPLATE_THUMB,
  buildTemplateJson,
  cardFromTemplate,
  faceFromCard,
  isTemplateId,
  normalizeTemplateName,
  parseTemplate,
  remapFaceAssets,
  type CardTemplate,
  type TemplateMeta,
} from "./template"

/** 模板根目录 `<appData>/templates`；无 Tauri（web 开发）时返回 `null`。 */
export async function templatesRoot(): Promise<string | null> {
  try {
    return join(await appDataDir(), TEMPLATE_DIR)
  } catch {
    return null
  }
}

/** 读取并校验一个模板；文件缺失 / 内容损坏时抛错。 */
async function readTemplate(root: string, id: string): Promise<CardTemplate> {
  const text = await packFs.readText(join(root, id, TEMPLATE_FILE))
  const tpl = parseTemplate(JSON.parse(text))
  if (!tpl) throw new Error("模板文件损坏")
  return tpl
}

/**
 * 列出全部模板，按创建时间降序。
 *
 * 单个模板读不出来（坏 JSON、校验不过、目录名与 id 不符）只跳过该条；无 Tauri 时返回空。
 */
export async function listTemplates(): Promise<CardTemplate[]> {
  const root = await templatesRoot()
  if (!root) return []
  let ids: string[]
  try {
    ids = await templateFs.listIds()
  } catch {
    return []
  }
  const out: CardTemplate[] = []
  for (const id of ids) {
    if (!isTemplateId(id)) continue
    try {
      const tpl = await readTemplate(root, id)
      // 目录名必须与内容里的 id 一致，避免改名目录之类的手动操作造成错位。
      if (tpl.meta.id === id) out.push(tpl)
    } catch {
      // 单个坏模板跳过，不影响其它模板。
    }
  }
  out.sort((a, b) => (a.meta.createdAt < b.meta.createdAt ? 1 : a.meta.createdAt > b.meta.createdAt ? -1 : 0))
  return out
}

/**
 * 把一张卡存成模板：写 `template.json`，并把引用素材（含缩略图）拷进模板目录。
 *
 * 源素材缺失时跳过（卡片本身已有缺失标记），模板照存；套用时若仍缺会明确报错。
 * 中途失败会尽力删掉半成品目录再抛出。
 *
 * @param card - 来源卡片（当前系列中的那张）。
 * @param name - 模板名（trim 后须 1–60 字）。
 */
export async function saveTemplateFromCard(card: Card, name: string): Promise<CardTemplate> {
  const safeName = normalizeTemplateName(name)
  const root = await templatesRoot()
  if (!root) throw new Error("无法访问应用数据目录")
  const packRoot = usePackStore.getState().rootDir
  if (!packRoot) throw new Error("当前没有打开的系列")

  const id = crypto.randomUUID()
  const dir = join(root, id)
  const face = faceFromCard(card)
  const meta: TemplateMeta = {
    id,
    name: safeName,
    createdAt: new Date().toISOString(),
    schemaVersion: CURRENT_SCHEMA_VERSION,
  }

  try {
    await packFs.ensureDir(dir)
    // 素材：源在系列内，保持相对路径拷贝。collectFaceAssets 可能含重复，去重后处理。
    for (const rel of [...new Set(collectFaceAssets(face))]) {
      const src = join(packRoot, rel)
      if (await packFs.pathExists(src)) {
        await packFs.copyAsset(src, dir, rel)
      }
    }
    // 缩略图尽力而为：预览是异步生成的，刚改完的卡可能还没有，缺了不报错。
    const thumbSrc = join(packRoot, previewPngRel(card.id))
    if (await packFs.pathExists(thumbSrc)) {
      await packFs.copyAsset(thumbSrc, dir, TEMPLATE_THUMB).catch(() => {})
    }
    await packFs.writeTextAtomic(
      join(dir, TEMPLATE_FILE),
      JSON.stringify(buildTemplateJson(meta, face), null, 2),
    )
  } catch (e) {
    await templateFs.remove(id).catch(() => {})
    throw e
  }
  return { meta, face }
}

/** 重命名模板：只改 `template.json` 的 `name`，其余保留。 */
export async function renameTemplate(id: string, name: string): Promise<void> {
  const safeName = normalizeTemplateName(name)
  if (!isTemplateId(id)) throw new Error("模板 id 非法")
  const root = await templatesRoot()
  if (!root) throw new Error("无法访问应用数据目录")
  const tpl = await readTemplate(root, id)
  const meta: TemplateMeta = { ...tpl.meta, name: safeName }
  await packFs.writeTextAtomic(
    join(root, id, TEMPLATE_FILE),
    JSON.stringify(buildTemplateJson(meta, tpl.face), null, 2),
  )
}

/** 删除一个模板目录（确认框由 UI 负责）。 */
export async function deleteTemplate(id: string): Promise<void> {
  if (!isTemplateId(id)) throw new Error("模板 id 非法")
  await templateFs.remove(id)
}

/**
 * 从模板新建一张卡：拷素材 → 组装新卡 → `importCard`（追加、重排编号、选中、可撤销）。
 *
 * @returns 新卡 ID；没有打开的系列时抛错。
 */
export async function applyTemplateAsNewCard(
  tpl: CardTemplate,
  hidden: boolean,
): Promise<string | null> {
  const { rootDir, importCard } = usePackStore.getState()
  if (!rootDir) throw new Error("当前没有打开的系列")
  const root = await templatesRoot()
  if (!root) throw new Error("无法访问应用数据目录")

  const mapping = await copyCardAssetsIntoPack(join(root, tpl.meta.id), tpl.face, rootDir)
  const card = cardFromTemplate({
    meta: tpl.meta,
    face: remapFaceAssets(tpl.face, mapping),
  })
  return importCard(card, hidden)
}

/**
 * 把模板套用到已有卡：拷素材 → 替换卡面（保留身份字段，可撤销）。
 *
 * 素材缺失 / 写入失败在拷贝阶段抛错并回滚，卡片数据不变。
 */
export async function applyTemplateToCard(tpl: CardTemplate, cardId: string): Promise<void> {
  const { rootDir, replaceCardFace } = usePackStore.getState()
  if (!rootDir) throw new Error("当前没有打开的系列")
  const root = await templatesRoot()
  if (!root) throw new Error("无法访问应用数据目录")

  const mapping = await copyCardAssetsIntoPack(join(root, tpl.meta.id), tpl.face, rootDir)
  replaceCardFace(cardId, remapFaceAssets(tpl.face, mapping))
}
