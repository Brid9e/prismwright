/**
 * 预览资产在系列内的相对路径（单一来源）。
 *
 * 产物落在系列内的 `.previews/` 隐藏子目录：与系列同生命周期（拷走系列即带走预览），又不与
 * `assets/` 里的用户素材混在一起。
 *
 * 全部是纯字符串拼接（不触盘），便于单测，也便于各处引用同一套命名而不写散落的魔法串。
 */
import { join } from "../../app/path"

/** 预览资产所在的系列内子目录。 */
export const PREVIEW_DIR = ".previews"

/** 记录「每张卡上次生成时的内容哈希」的清单文件（系列内相对路径）。 */
export const MANIFEST_REL = join(PREVIEW_DIR, "manifest.json")

/** 静态正视角 PNG 的系列内相对路径。 */
export function previewPngRel(cardId: string): string {
  return join(PREVIEW_DIR, `${cardId}.png`)
}
