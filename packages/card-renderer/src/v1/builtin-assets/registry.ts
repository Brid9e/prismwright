/**
 * 内置图案素材注册表（边框 / 花纹 / 蒙版）。
 *
 * 每个素材以虚拟路径 `builtin:<id>` 落盘进图片字段（`image.path` / `imageMask.path`），
 * 渲染端按此注册表解析成 SVG 纹理，不读卡包目录。id 一经发布不改名（跨会话引用）。
 * 扩充方式：在 frames / patterns / masks 里加生成函数，再到本表加一条，并在
 * `effect.json` 的 `builtinAssets` 下补中英文名。
 */
import { BUILTIN_ASSET_PREFIX, isBuiltinAsset } from "@prismwright/schema"
export { isBuiltinAsset } from "@prismwright/schema"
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
import {
  maskCloudScroll,
  maskCornerFans,
  maskDiamondLattice,
  maskHalftoneDots,
  maskOrnateFrame,
  maskSunburstRays,
} from "./masks"

export type BuiltinAssetCategory = "frame" | "pattern" | "mask"

export interface BuiltinAsset {
  /** 稳定标识（落盘为 `builtin:<id>`）。 */
  readonly id: string
  /** `effect` 命名空间下的 i18n 键（素材名）。 */
  readonly labelKey: string
  readonly category: BuiltinAssetCategory
  /** 完整 SVG 文档（640×896，viewBox 0 0 500 700）。 */
  readonly svg: string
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
  { id: "mask-ornate-frame", category: "mask", label: "装饰边框", make: maskOrnateFrame },
  { id: "mask-corner-fans", category: "mask", label: "四角扇形", make: maskCornerFans },
  { id: "mask-sunburst-rays", category: "mask", label: "放射光芒", make: maskSunburstRays },
  { id: "mask-cloud-scroll", category: "mask", label: "祥云纹", make: maskCloudScroll },
  { id: "mask-halftone-dots", category: "mask", label: "半调圆点", make: maskHalftoneDots },
  { id: "mask-diamond-lattice", category: "mask", label: "菱形格", make: maskDiamondLattice },
]

/** 把素材 id 转成 camelCase 的 i18n 键段（`frame-deco-gold` → `frameDecoGold`）。 */
function camelId(id: string): string {
  return id.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase())
}

export const BUILTIN_ASSETS: readonly BuiltinAsset[] = SEEDS.map((seed) => ({
  id: seed.id,
  labelKey: `builtinAssets.${camelId(seed.id)}`,
  category: seed.category,
  svg: seed.make(),
}))

const BY_ID = new Map(BUILTIN_ASSETS.map((a) => [a.id, a]))

/** 素材 id → 落盘路径（`builtin:<id>`）。 */
export function builtinAssetPath(id: string): string {
  return `${BUILTIN_ASSET_PREFIX}${id}`
}

/** 按落盘路径查素材；非内置路径或未知 id 返回 null。 */
export function findBuiltinAsset(path: string): BuiltinAsset | null {
  if (!isBuiltinAsset(path)) return null
  return BY_ID.get(path.slice(BUILTIN_ASSET_PREFIX.length)) ?? null
}

/** 按落盘路径取 SVG 文本；找不到返回 null。 */
export function builtinAssetSvg(path: string): string | null {
  return findBuiltinAsset(path)?.svg ?? null
}

/** 某分类下的全部素材（保持注册表顺序）。 */
export function builtinAssetsByCategory(category: BuiltinAssetCategory): readonly BuiltinAsset[] {
  return BUILTIN_ASSETS.filter((a) => a.category === category)
}
