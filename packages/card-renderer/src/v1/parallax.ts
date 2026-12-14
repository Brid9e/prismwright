/**
 * 图层视差 / 距离感的纯数学（零 three 依赖，交互视图与帧渲染器共用）。
 *
 * 位移幅度与 `tools/layer-parallax-preview.html` 对齐（满幅位移 28/480、18/672）；
 * 但归一化不再在 14° 处封顶——整个可倾斜范围（±TILT_MAX，50°）内都连续变化，
 * 倾斜越大视差越大，不会转着转着突然停住。
 * - 倾斜映射：`sin(tilt) / sin(TILT_MAX)`（透视下深度不同层的相对横移随旋转角的正弦增长，
 *   全程单调、无平台）；
 * - 距离缩放：1 + distance * 0.12（−1..1 → 0.88..1.12）。
 */
import { TILT_MAX } from "./tilt"

/** 视差归一化用的最大倾角（弧度，= 卡面可倾斜上限 50°）。 */
export const PARALLAX_TILT_NORM = TILT_MAX
/** 视差在最大倾角时的水平位移（占卡宽）。 */
export const PARALLAX_SHIFT_X = 28 / 480
/** 视差在最大倾角时的垂直位移（占卡高）。 */
export const PARALLAX_SHIFT_Y = 18 / 672
/** 距离感满幅（distance ±1）时的缩放增量。 */
export const PARALLAX_SCALE = 0.12

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const SIN_MAX = Math.sin(PARALLAX_TILT_NORM)

/** 把倾角角映射到 [-1, 1]：±TILT_MAX → ±1，区间内随角度单调增长（正弦曲线）。 */
function normalizeTilt(angle: number): number {
  const a = clamp(angle, -PARALLAX_TILT_NORM, PARALLAX_TILT_NORM)
  return Math.sin(a) / SIN_MAX
}

export interface ParallaxTilt {
  x: number
  y: number
}

/**
 * 视差位移（内容 UV 的平移量，x = 卡宽比例、y = 卡高比例、y 向上）。
 *
 * 卡牌朝某方向倾斜，正视差的层朝同一方向移动；负视差反向。整个倾斜范围内都连续移动。
 * `tilt` 是 app 的旋转角（弧度，x 绕 X 轴 / y 绕 Y 轴；翻面时 y 已减去静止角）。
 */
export function parallaxOffset(tilt: ParallaxTilt, parallax: number): [number, number] {
  const nx = normalizeTilt(tilt.y)
  const ny = normalizeTilt(tilt.x)
  return [nx * parallax * PARALLAX_SHIFT_X, -ny * parallax * PARALLAX_SHIFT_Y]
}

/** 距离感缩放：`1 + distance * 0.12`（正 = 近 / 放大，负 = 远 / 缩小）。 */
export function parallaxScale(distance: number): number {
  return 1 + clamp(distance, -1, 1) * PARALLAX_SCALE
}

/**
 * 视差用的「相对当前朝外面的倾斜」。
 *
 * 翻面时 `tilt.y` 是累积翻面角（背面静止在 π、正面静止在 landed = 0 或 2π）；
 * 直接拿它算视差会在翻到背面后偏离巨大，故先减去当前面的静止角。
 */
export function faceParallaxTilt(
  tilt: ParallaxTilt,
  back: boolean,
  landed: number,
): ParallaxTilt {
  return { x: tilt.x, y: tilt.y - (back ? Math.PI : landed) }
}
