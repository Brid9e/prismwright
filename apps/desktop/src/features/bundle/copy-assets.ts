/**
 * 把卡片引用的素材从「源根」拷入当前系列。
 *
 * 两个调用方共用：
 * - `.card` 单卡导入：源根是 Rust 解包后的临时目录（`bundleFs.extract` 的 `dir`）；
 * - 模板套用：源根是 `<appData>/templates/<id>/`。
 *
 * 素材去重是**按内容**而不是按路径：同名文件可能同时存在，字节相同就直接复用，不同才
 * 另存到 `assets/imported/<uuid>-<basename>`。这样反复套用同一个模板不会堆出一堆内容
 * 相同的副本。任何一步失败都先把本次新写入的文件移入回收站再抛错，不留半成品。
 */
import { collectFaceAssets, type CardFace } from "@prismwright/schema"
import { basename, join } from "../../app/path"
import { packFs } from "../../tauri/pack-fs"

/**
 * 校验清单里给出的素材相对路径。
 *
 * 路径来自外部文件（`.card` 的 `card.json` / 模板的 `template.json`），不能假定规整：
 * `../../../secret` 之类的写法会让 `join(源根, rel)` 解析到源目录之外。这里按 Rust
 * `safe_join` 的同一套规则先挡掉（绝对路径、盘符、`..`、`:`、结尾点/空格）。
 *
 * @throws 路径不合法。
 */
export function assertSafeAssetPath(rel: string): void {
  const segments = rel.split(/[\\/]/)
  const bad =
    rel === "" ||
    rel.startsWith("/") ||
    rel.startsWith("\\") ||
    /^[A-Za-z]:/.test(rel) ||
    segments.some(
      (s) =>
        s === "" ||
        s === "." ||
        s === ".." ||
        s.includes(":") ||
        s.endsWith(".") ||
        s.endsWith(" "),
    )
  if (bad) throw new Error(`素材路径不合法：${rel}`)
}

/** 逐字节比较两个二进制缓冲区。 */
function sameBytes(a: ArrayBuffer, b: ArrayBuffer): boolean {
  if (a.byteLength !== b.byteLength) return false
  const left = new Uint8Array(a)
  const right = new Uint8Array(b)
  for (let i = 0; i < left.length; i += 1) {
    if (left[i] !== right[i]) return false
  }
  return true
}

/**
 * 把卡面引用的素材从 `sourceRoot` 拷入 `packRoot`，返回 `源相对路径 → 系列内相对路径` 映射。
 *
 * 先整体预检（路径合法 + 源内素材齐全），任何一项不过就一个字节都不写；拷贝中途失败
 * 会把本次新写入的文件移入回收站后重新抛出。
 *
 * @param sourceRoot - 素材来源根目录（解包临时目录或模板目录）的绝对路径。
 * @param face - 卡面（决定要拷哪些素材）。
 * @param packRoot - 目标系列根目录的绝对路径。
 * @returns 映射表；调用方据此 `remapAssetPaths` 改卡片内的引用。
 */
export async function copyCardAssetsIntoPack(
  sourceRoot: string,
  face: CardFace,
  packRoot: string,
): Promise<Map<string, string>> {
  const rels = collectFaceAssets(face)
  // 先整体预检：路径合法 + 源内素材齐全。任何一项不过就一个字节都不往系列里写，
  // 否则拷到一半失败会留下孤儿文件。
  for (const rel of rels) {
    assertSafeAssetPath(rel)
    if (!(await packFs.pathExists(join(sourceRoot, rel)))) {
      throw new Error(`缺少素材：${rel}`)
    }
  }

  const mapping = new Map<string, string>()
  /** 本次新写入系列的文件，失败时用来回滚。 */
  const created: string[] = []
  try {
    for (const rel of rels) {
      const source = join(sourceRoot, rel)
      const target = join(packRoot, rel)
      if (!(await packFs.pathExists(target))) {
        // 目标没有同名文件：原路径落盘，卡内引用保持不变。
        await packFs.copyAsset(source, packRoot, rel)
        created.push(rel)
        mapping.set(rel, rel)
        continue
      }
      if (sameBytes(await packFs.readFileBytes(source), await packFs.readFileBytes(target))) {
        // 内容一致：复用既有文件，反复导入 / 套用不会堆副本。
        mapping.set(rel, rel)
        continue
      }
      const newRel = `assets/imported/${crypto.randomUUID()}-${basename(rel)}`
      await packFs.copyAsset(source, packRoot, newRel)
      created.push(newRel)
      mapping.set(rel, newRel)
    }
    return mapping
  } catch (e) {
    // 走回收站而不是直接删除：这里没有现成的「删系列内文件」命令，回收站会由下次
    // 打开系列时的 purge 自动收敛，也不会留下悬空引用。
    for (const rel of created) {
      await packFs.moveToTrash(packRoot, rel).catch(() => {})
    }
    throw e
  }
}
