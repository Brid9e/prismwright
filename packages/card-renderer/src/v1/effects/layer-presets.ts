/**
 * 图层全息预设（Holo Presets）配方表——单一来源。
 *
 * 一个预设 = 当前图层的「渐变 + 网格 / 摩尔纹 / 光泽 + 图层混合模式 / 不透明度」整套现有参数
 * （不引入任何新渲染概念、不存 preset 字段）。`applyLayerPreset` 把这张表里对应配方写入图层；
 * `matchLayerPreset` 按当前图层参数反查匹配的预设（用于面板高亮 / 已调整）。
 *
 * 数值只使用现有 schema 的字段（含本次补进光泽的 sparkle 三字段与图层混合模式新值），
 * 由 `layerPresetPatch` 统一过 schema 校验。色板来自 `tools/gloss-film-preview.html` 的
 * 预设调色板；观感可对照预览再调本表常数。
 */
import {
  GlossParamsSchema,
  GradientParamsSchema,
  HoloGridParamsSchema,
  MoireParamsSchema,
  evenlySpacedStops,
  type BlendMode,
  type ColorStop,
  type GlossParams,
  type GradientParams,
  type HoloGridParams,
  type Layer,
  type MoireParams,
} from "@prismwright/schema"
import { EFFECT_REGISTRY } from "./registry"

export type LayerPresetId =
  | "holo"
  | "rainbow"
  | "gold"
  | "silver"
  | "npr"
  | "cosmos"
  | "laser"
  | "glitter"
  | "prism"

export interface LayerPresetDef {
  /** 渐变调色板（写进 gradient.colors；均匀铺在相位域 0..1）。 */
  colors: readonly ColorStop[]
  /** 渐变上的斜坡 / 相位参数（写进现有 gradient 字段）。 */
  gradient: Omit<Partial<GradientParams>, "colors">
  holoGrid: Partial<HoloGridParams> | null
  moire: Partial<MoireParams> | null
  /** 0–2 条光泽（带新 sparkle 字段）。 */
  gloss: ReadonlyArray<Partial<GlossParams>>
  blend: BlendMode
  opacity: number
}

/** 配方表（顺序 = 预设面板顺序）。 */
export const LAYER_PRESET_IDS: readonly LayerPresetId[] = [
  "holo",
  "rainbow",
  "gold",
  "silver",
  "npr",
  "cosmos",
  "laser",
  "glitter",
  "prism",
]

const HOLO_COLORS = ["#7A95FF", "#D875FF", "#FF7A75", "#FFED61", "#A8FF61", "#85FFF7"] as const
const RAINBOW_COLORS = [
  "#942929",
  "#98752F",
  "#598F24",
  "#248F8F",
  "#2B639C",
  "#5E247B",
  "#CC388C",
] as const
const GOLD_COLORS = ["#C69910", "#FFEB85", "#825517", "#FFD83D", "#6B5019", "#FFF3A3"] as const
const SILVER_COLORS = ["#495D79", "#D3E0EE", "#3F465A", "#A9C7D6", "#626784", "#EBF4FA"] as const
const NPR_COLORS = ["#8199F8", "#D377F8", "#74E5FB", "#AA84F5", "#74B8FB", "#F584D9"] as const
const COSMOS_COLORS = ["#2B5BEE", "#6E30E8", "#3DB8F5", "#B34CE6", "#74E5FB", "#7468F3"] as const
const LASER_COLORS = ["#70E7FF", "#66BFFF", "#7A90FF", "#B27AFF", "#FF70E7", "#7AFFF6"] as const
const GLITTER_COLORS = ["#FFE8A3", "#FFE770", "#F7BA64", "#FFF3C2", "#FFFF8F", "#F8CD77"] as const

const stops = (colors: readonly string[]): readonly ColorStop[] => evenlySpacedStops(colors)

const GRADIENT_BASE: Omit<Partial<GradientParams>, "colors"> = {
  composite: "palette",
  mode: "parallel",
  twist: 0,
  twistSeed: 0,
  distortionStrength: 5,
  phaseSpeed: 1,
  tiltGain: 1.4,
  noiseStrength: 0,
  transition: 1,
  offsetX: 0,
  offsetY: 0,
  straight: 1,
}

const GLOSS_BASE: Partial<GlossParams> = {
  twist: 0,
  twistSeed: 0,
  asMask: false,
  offsetX: 0,
  offsetY: 0,
}

export const LAYER_PRESETS: Record<LayerPresetId, LayerPresetDef> = {
  holo: {
    colors: stops(HOLO_COLORS),
    gradient: { ...GRADIENT_BASE, count: 9, angle: 35 },
    holoGrid: { count: 1, angle: 35, density: 40, width: 0.08, strength: 0.25 },
    moire: { mode: "parallel", angle: 35, density: 18, depth: 0.18, contentRelief: 0.5 },
    gloss: [
      {
        ...GLOSS_BASE,
        mode: "parallel",
        count: 2,
        spacing: 0.55,
        width: 0.18,
        angle: 35,
        intensity: 0.35,
        softness: 0.9,
        sparkle: 0.45,
        sparkleDensity: 0.6,
        sparkleSize: 1.1,
      },
    ],
    blend: "color-dodge",
    opacity: 1,
  },
  rainbow: {
    colors: stops(RAINBOW_COLORS),
    gradient: { ...GRADIENT_BASE, count: 13, angle: 125 },
    holoGrid: { count: 1, angle: 20, density: 35, width: 0.07, strength: 0.18 },
    moire: { mode: "parallel", angle: 20, density: 14, depth: 0.15, contentRelief: 0.4 },
    gloss: [
      {
        ...GLOSS_BASE,
        mode: "parallel",
        count: 2,
        spacing: 0.6,
        width: 0.2,
        angle: 125,
        intensity: 0.4,
        softness: 0.9,
        sparkle: 0.55,
        sparkleDensity: 0.65,
        sparkleSize: 1.1,
      },
    ],
    blend: "color-dodge",
    opacity: 1,
  },
  gold: {
    colors: stops(GOLD_COLORS),
    gradient: { ...GRADIENT_BASE, count: 8, angle: 65 },
    holoGrid: { count: 2, angle: 60, density: 30, width: 0.1, strength: 0.35 },
    moire: { mode: "parallel", angle: 60, density: 26, depth: 0.4, contentRelief: 0.8 },
    gloss: [
      {
        ...GLOSS_BASE,
        mode: "parallel",
        count: 1,
        spacing: 0.5,
        width: 0.25,
        angle: 60,
        intensity: 0.38,
        softness: 0.9,
        sparkle: 0.5,
        sparkleDensity: 0.55,
        sparkleSize: 1,
      },
    ],
    blend: "hard-light",
    opacity: 1,
  },
  silver: {
    colors: stops(SILVER_COLORS),
    gradient: { ...GRADIENT_BASE, count: 8, angle: 70 },
    holoGrid: { count: 2, angle: 70, density: 32, width: 0.1, strength: 0.32 },
    moire: { mode: "parallel", angle: 70, density: 28, depth: 0.42, contentRelief: 0.8 },
    gloss: [
      {
        ...GLOSS_BASE,
        mode: "parallel",
        count: 1,
        spacing: 0.5,
        width: 0.25,
        angle: 70,
        intensity: 0.36,
        softness: 0.9,
        sparkle: 0.45,
        sparkleDensity: 0.5,
        sparkleSize: 1,
      },
    ],
    blend: "hard-light",
    opacity: 1,
  },
  npr: {
    colors: stops(NPR_COLORS),
    gradient: { ...GRADIENT_BASE, count: 7, angle: 55 },
    holoGrid: { count: 2, angle: 55, density: 55, width: 0.12, strength: 0.45 },
    moire: { mode: "parallel", angle: 55, density: 24, depth: 0.25, contentRelief: 0.5 },
    gloss: [
      {
        ...GLOSS_BASE,
        mode: "parallel",
        count: 4,
        spacing: 0.3,
        width: 0.12,
        angle: 55,
        intensity: 0.3,
        softness: 0.9,
        sparkle: 0.35,
        sparkleDensity: 0.6,
        sparkleSize: 0.9,
      },
    ],
    blend: "color-dodge",
    opacity: 1,
  },
  cosmos: {
    colors: stops(COSMOS_COLORS),
    gradient: { ...GRADIENT_BASE, count: 10, angle: 25 },
    holoGrid: null,
    moire: { mode: "parallel", angle: 25, density: 12, depth: 0.1, contentRelief: 0.2 },
    gloss: [
      {
        ...GLOSS_BASE,
        mode: "radial",
        count: 1,
        spacing: 0.5,
        width: 0.3,
        angle: 0,
        intensity: 0.3,
        softness: 1,
        sparkle: 0.85,
        sparkleDensity: 0.8,
        sparkleSize: 1.3,
      },
    ],
    blend: "color-dodge",
    opacity: 1,
  },
  laser: {
    colors: stops(LASER_COLORS),
    gradient: { ...GRADIENT_BASE, count: 12, angle: 70 },
    holoGrid: { count: 2, angle: 70, density: 45, width: 0.1, strength: 0.35 },
    moire: { mode: "parallel", angle: 70, density: 26, depth: 0.35, contentRelief: 0.7 },
    gloss: [
      {
        ...GLOSS_BASE,
        mode: "parallel",
        count: 3,
        spacing: 0.4,
        width: 0.14,
        angle: 70,
        intensity: 0.35,
        softness: 0.9,
        sparkle: 0.5,
        sparkleDensity: 0.7,
        sparkleSize: 1,
      },
    ],
    blend: "color-dodge",
    opacity: 1,
  },
  glitter: {
    colors: stops(GLITTER_COLORS),
    gradient: { ...GRADIENT_BASE, count: 6, angle: 30 },
    holoGrid: null,
    moire: { mode: "parallel", angle: 30, density: 12, depth: 0.1, contentRelief: 0.25 },
    gloss: [
      {
        ...GLOSS_BASE,
        mode: "parallel",
        count: 1,
        spacing: 0.5,
        width: 0.2,
        angle: 30,
        intensity: 0.25,
        softness: 0.9,
        sparkle: 0.9,
        sparkleDensity: 0.85,
        sparkleSize: 1.2,
      },
    ],
    blend: "color-dodge",
    opacity: 1,
  },
  prism: {
    colors: stops(RAINBOW_COLORS),
    gradient: { ...GRADIENT_BASE, count: 11, angle: 45 },
    holoGrid: { count: 2, angle: 45, density: 40, width: 0.1, strength: 0.35 },
    moire: { mode: "parallel", angle: 45, density: 30, depth: 0.42, contentRelief: 0.8 },
    gloss: [
      {
        ...GLOSS_BASE,
        mode: "parallel",
        count: 2,
        spacing: 0.5,
        width: 0.2,
        angle: 45,
        intensity: 0.38,
        softness: 0.9,
        sparkle: 0.55,
        sparkleDensity: 0.65,
        sparkleSize: 1.1,
      },
    ],
    blend: "hard-light",
    opacity: 1,
  },
}

/** 一个预设展开后的完整参数（过 schema 校验 / 补默认值）。 */
export interface LayerPresetPatch {
  gradient: GradientParams
  holoGrid: HoloGridParams | null
  moire: MoireParams | null
  gloss: GlossParams[]
  blend: BlendMode
  opacity: number
}

const patchCache = new Map<LayerPresetId, LayerPresetPatch>()

/** 取某预设的完整参数对象（缓存 + 深拷贝由调用方按需；此处返回只读语义，请勿原地改）。 */
export function layerPresetPatch(preset: LayerPresetId): LayerPresetPatch {
  const hit = patchCache.get(preset)
  if (hit) return hit
  const def = LAYER_PRESETS[preset]
  const patch: LayerPresetPatch = {
    gradient: GradientParamsSchema.parse({
      ...EFFECT_REGISTRY.gradient.defaultParams(),
      ...def.gradient,
      colors: def.colors,
    }),
    holoGrid: def.holoGrid
      ? HoloGridParamsSchema.parse({
          ...EFFECT_REGISTRY.holoGrid.defaultParams(),
          ...def.holoGrid,
        })
      : null,
    moire: def.moire
      ? MoireParamsSchema.parse({
          ...EFFECT_REGISTRY.moire.defaultParams(),
          ...def.moire,
        })
      : null,
    gloss: def.gloss.map((g) =>
      GlossParamsSchema.parse({ ...EFFECT_REGISTRY.gloss.defaultParams(), ...g }),
    ),
    blend: def.blend,
    opacity: def.opacity,
  }
  patchCache.set(preset, patch)
  return patch
}

/** 深比较（纯数据：原语 / 数组 / 普通对象；忽略 undefined 键与键顺序）。 */
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
    return a.every((item, i) => sameValue(item, b[i]))
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ao = a as Record<string, unknown>
    const bo = b as Record<string, unknown>
    const keys = new Set([...Object.keys(ao), ...Object.keys(bo)])
    for (const k of keys) {
      if (ao[k] === undefined && bo[k] === undefined) continue
      if (!sameValue(ao[k], bo[k])) return false
    }
    return true
  }
  return false
}

/** 从一个图层里取各 kind 的效果参数列表（顺序保留，enabled/disabled 都算）。 */
function gradientsOf(layer: Layer): GradientParams[] {
  const out: GradientParams[] = []
  for (const e of layer.effects) if (e.kind === "gradient") out.push(e.params)
  return out
}
function holoGridsOf(layer: Layer): HoloGridParams[] {
  const out: HoloGridParams[] = []
  for (const e of layer.effects) if (e.kind === "holoGrid") out.push(e.params)
  return out
}
function moiresOf(layer: Layer): MoireParams[] {
  const out: MoireParams[] = []
  for (const e of layer.effects) if (e.kind === "moire") out.push(e.params)
  return out
}
function glossesOf(layer: Layer): GlossParams[] {
  const out: GlossParams[] = []
  for (const e of layer.effects) if (e.kind === "gloss") out.push(e.params)
  return out
}

/**
 * 当前图层是否匹配某个预设配方。
 *
 * 比较范围 = 配方覆盖的 kind 列表（gradient 必须恰好 1 条，holoGrid / moire / gloss 的条目数与
 * 参数逐项相等）以及 `layer.blend` / `layer.opacity`；其它 kind（image / mask / text）与子层不影响
 * 判定。完全相等返回该预设 id；否则 null。
 */
export function matchLayerPreset(layer: Layer): LayerPresetId | null {
  for (const id of LAYER_PRESET_IDS) {
    const patch = layerPresetPatch(id)
    const gradients = gradientsOf(layer)
    if (gradients.length !== 1 || !sameValue(gradients[0], patch.gradient)) continue

    const grids = holoGridsOf(layer)
    if (patch.holoGrid === null ? grids.length !== 0 : grids.length !== 1 || !sameValue(grids[0], patch.holoGrid)) {
      continue
    }

    const moires = moiresOf(layer)
    if (patch.moire === null ? moires.length !== 0 : moires.length !== 1 || !sameValue(moires[0], patch.moire)) {
      continue
    }

    const glosses = glossesOf(layer)
    if (glosses.length !== patch.gloss.length) continue
    if (!patch.gloss.every((params, i) => sameValue(glosses[i], params))) continue

    if (layer.blend !== patch.blend || layer.opacity !== patch.opacity) continue
    return id
  }
  return null
}

/**
 * 仅按「渐变调色板」反查预设（用于「已调整」提示：调色板还是某预设的，但其它参数被改过）。
 * 多个预设共享调色板时取列表里第一个。
 */
export function matchLayerPresetPalette(layer: Layer): LayerPresetId | null {
  const gradient = gradientsOf(layer)[0]
  if (!gradient) return null
  for (const id of LAYER_PRESET_IDS) {
    if (sameValue(gradient.colors, layerPresetPatch(id).gradient.colors)) return id
  }
  return null
}
