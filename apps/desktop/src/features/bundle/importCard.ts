/**
 * 单卡工程（`.card`）导入。
 *
 * 文件先由 Rust 解包到临时目录（`bundleFs.extract`），这里只做「把素材落进当前系列」
 * 与「把卡片并进列表」。临时目录无论成败都在 `finally` 里清掉——它由系统临时区承载，
 * 不清理会随每次导入累积。
 *
 * 素材的预检、按内容去重、失败回滚在 {@link copyCardAssetsIntoPack} 里，和模板套用共用
 * 同一份实现（见 `./copy-assets.ts`）。
 */
import { CardSchema, migrateCardFace, type Card } from "@prismwright/schema"
import { join, toPackDirName } from "../../app/path"
import { usePackStore } from "../../store/packStore"
import { useUiStore } from "../../store/uiStore"
import { packFs } from "../../tauri/pack-fs"
import { bundleFs } from "../../tauri/bundle"
import { copyCardAssetsIntoPack } from "./copy-assets"
import { nextAvailableDir } from "./importSeries"
import type { BundleManifest } from "./model"

/**
 * 递归替换对象里所有命中映射的字符串（卡片字段、效果参数、图层子树都能覆盖）。
 *
 * 不原地改：调用方拿一份新对象交给 `importCard`，源对象仍可用于比较或重试。
 */
export function remapAssetPaths<T>(value: T, mapping: Map<string, string>): T {
  if (typeof value === "string") return (mapping.get(value) ?? value) as T
  if (Array.isArray(value)) {
    return value.map((item) => remapAssetPaths(item, mapping)) as T
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {}
    for (const [key, child] of Object.entries(value)) {
      out[key] = remapAssetPaths(child, mapping)
    }
    return out as T
  }
  return value
}

/**
 * 把 `.card` 导入当前系列；没有打开的系列时按卡名新建一个再导入。
 *
 * @param path - 工程文件绝对路径。
 * @param manifest - 已解析的清单（决定卡名、目标列表与新建系列时的名字）。
 */
export async function importCardBundle(path: string, manifest: BundleManifest): Promise<void> {
  const extracted = await bundleFs.extract(path)
  try {
    // 旧 .card 包没有走 parsePack；这里补 v8→v9 的 face 迁移，否则老卡的前景图会丢。
    const card = CardSchema.parse(
      migrateCardFace(JSON.parse(await packFs.readText(join(extracted.dir, "card.json")))),
    ) as Card

    const rootDir = await ensurePack(manifest)
    // 共享拷贝：预检路径与齐全性、按内容去重、失败回滚，返回路径映射。
    const mapping = await copyCardAssetsIntoPack(extracted.dir, card, rootDir)

    // 清单缺 list 时按常规列表处理：老工程/手写清单不该因此落到隐藏列表里。
    const hidden = manifest.card?.list === "hiddenCards"
    usePackStore.getState().importCard(remapAssetPaths(card, mapping), hidden)
  } finally {
    // 清理失败不影响导入结果；临时目录的残留由系统临时区兜底回收。
    await bundleFs.cleanup(extracted.dir).catch(() => {})
  }
}

/**
 * 确保有打开的系列，返回其根目录。
 *
 * 没有系列时按卡名在 `uiStore.newPackDir` 下新建一个：单卡导入不该要求用户先手动建系列。
 */
async function ensurePack(manifest: BundleManifest): Promise<string> {
  const existing = usePackStore.getState().rootDir
  if (existing) return existing

  const baseDir = useUiStore.getState().newPackDir
  if (!baseDir) {
    throw new Error("尚未设置默认新建目录，请到设置里选一个。")
  }
  const name = manifest.card?.name?.trim() || manifest.series?.name?.trim() || "导入的卡片"
  const dir = await nextAvailableDir(baseDir, toPackDirName(name))
  await usePackStore.getState().newPack(name, dir)
  const rootDir = usePackStore.getState().rootDir
  if (!rootDir) throw new Error("新建系列失败")
  return rootDir
}
