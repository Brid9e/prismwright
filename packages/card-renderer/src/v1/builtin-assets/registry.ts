/**
 * 内置图案素材注册表（边框 / 花纹，一套素材两用）。
 *
 * 每个素材以虚拟路径落盘进图片字段：
 * - 图片：`builtin:<id>`（彩色透明底 SVG）；
 * - 图像蒙版：`builtin:mask/<id>`（同一图案的白底纯黑版本，由 {@link toMaskSvg} 派生）。
 *
 * 这样「图案预设」与「蒙版预设」完全共用同一套素材与选择列表，不再维护两套图案。
 * 渲染端按本注册表解析成 SVG 纹理，不读卡包目录。id 一经发布不改名。
 * 扩充方式：在 frames / patterns 里加生成函数，到本表加一条，并在 `effect.json` 的
 * `builtinAssets` 下补中英文名。
 */
import { BUILTIN_ASSET_PREFIX, isBuiltinAsset } from "@prismwright/schema"
export { isBuiltinAsset } from "@prismwright/schema"
import { toMaskSvg } from "./svg"
import {
  frameCelestialGold,
  frameClassicGold,
  frameDecoGold,
  frameFloralGold,
  frameTechCyan,
} from "./frames"
import {
  patternCircuitCyan,
  patternDiamondLattice,
  patternFretGold,
  patternGuillocheGold,
  patternHalftoneDots,
  patternSeigaihaGold,
  patternSparklesGold,
  patternSunburstGold,
  patternXiangyunGold,
} from "./patterns"

export type BuiltinAssetCategory = "frame" | "pattern"

export interface BuiltinAsset {
  /** 稳定标识（落盘为 `builtin:<id>`，蒙版为 `builtin:mask/<id>`）。 */
  readonly id: string
  /** `effect` 命名空间下的 i18n 键（素材名）。 */
  readonly labelKey: string
  readonly category: BuiltinAssetCategory
  /** 图片用 SVG（透明底彩色，640×896，viewBox 0 0 500 700）。 */
  readonly svg: string
  /** 蒙版用 SVG（同一图案的白底纯黑版本）。 */
  readonly maskSvg: string
}

interface AssetSeed {
  id: string
  category: BuiltinAssetCategory
  label: string
  make: () => string
}

const SEEDS: readonly AssetSeed[] = [
  { id: "frame-deco-gold", category: "frame", label: "Art-Deco 金边", make: frameDecoGold },
  { id: "frame-classic-gold", category: "frame", label: "古典卷草金边", make: frameClassicGold },
  { id: "frame-celestial-gold", category: "frame", label: "星月金边", make: frameCelestialGold },
  { id: "frame-tech-cyan", category: "frame", label: "科技切角青边", make: frameTechCyan },
  { id: "frame-floral-gold", category: "frame", label: "花叶金边", make: frameFloralGold },
  { id: "pattern-guilloche-gold", category: "pattern", label: "金色扭索纹", make: patternGuillocheGold },
  { id: "pattern-sunburst-gold", category: "pattern", label: "金色星芒", make: patternSunburstGold },
  { id: "pattern-xiangyun-gold", category: "pattern", label: "金色祥云纹", make: patternXiangyunGold },
  { id: "pattern-seigaiha-gold", category: "pattern", label: "金色青海波", make: patternSeigaihaGold },
  { id: "pattern-diamond-lattice", category: "pattern", label: "菱形格", make: patternDiamondLattice },
  { id: "pattern-halftone-dots", category: "pattern", label: "半调圆点", make: patternHalftoneDots },
  { id: "pattern-circuit-cyan", category: "pattern", label: "科技电路纹", make: patternCircuitCyan },
  { id: "pattern-sparkles-gold", category: "pattern", label: "金色星点", make: patternSparklesGold },
  { id: "pattern-fret-gold", category: "pattern", label: "回纹金边", make: patternFretGold },
]

/** 把素材 id 转成 camelCase 的 i18n 键段（`frame-deco-gold` → `frameDecoGold`）。 */
function camelId(id: string): string {
  return id.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase())
}

export const BUILTIN_ASSETS: readonly BuiltinAsset[] = SEEDS.map((seed) => {
  const svg = seed.make()
  return {
    id: seed.id,
    labelKey: `builtinAssets.${camelId(seed.id)}`,
    category: seed.category,
    svg,
    maskSvg: toMaskSvg(svg),
  }
})

const BY_ID = new Map(BUILTIN_ASSETS.map((a) => [a.id, a]))

/** 蒙版路径在 `builtin:` 之后的前缀段：`builtin:mask/<id>`。 */
const MASK_SEGMENT = "mask/"

/** 图片路径：素材 id → `builtin:<id>`。 */
export function builtinAssetPath(id: string): string {
  return `${BUILTIN_ASSET_PREFIX}${id}`
}

/** 蒙版路径：素材 id → `builtin:mask/<id>`（同一图案的白底纯黑版本）。 */
export function builtinMaskAssetPath(id: string): string {
  return `${BUILTIN_ASSET_PREFIX}${MASK_SEGMENT}${id}`
}

/** 路径是否指向内置素材的蒙版变体（`builtin:mask/<id>`）。 */
export function isBuiltinMaskAssetPath(path: string): boolean {
  return path.startsWith(`${BUILTIN_ASSET_PREFIX}${MASK_SEGMENT}`)
}

function idOf(path: string): string | null {
  if (!isBuiltinAsset(path)) return null
  const rest = path.slice(BUILTIN_ASSET_PREFIX.length)
  if (rest.startsWith(MASK_SEGMENT)) return rest.slice(MASK_SEGMENT.length)
  return rest
}

/** 按落盘路径（图片或蒙版变体）查素材；非内置路径或未知 id 返回 null。 */
export function findBuiltinAsset(path: string): BuiltinAsset | null {
  const id = idOf(path)
  return id === null ? null : (BY_ID.get(id) ?? null)
}

/** 按落盘路径取 SVG 文本（蒙版路径返回白底纯黑版本）；找不到返回 null。 */
export function builtinAssetSvg(path: string): string | null {
  const asset = findBuiltinAsset(path)
  if (!asset) return null
  return isBuiltinMaskAssetPath(path) ? asset.maskSvg : asset.svg
}

/** 某分类下的全部素材（保持注册表顺序）。 */
export function builtinAssetsByCategory(category: BuiltinAssetCategory): readonly BuiltinAsset[] {
  return BUILTIN_ASSETS.filter((a) => a.category === category)
}
