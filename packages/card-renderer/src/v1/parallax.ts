/**
 * 图层视差 / 距离感的纯数学（零 three 依赖，交互视图与帧渲染器共用）。
 *
 * 数值与 `tools/layer-parallax-preview.html` 对齐：
 * - 倾斜归一化：0.25 rad（≈14°）为 1，更大的倾斜饱和到 ±1；
 * - 视差位移（UV，按卡宽 / 卡高比例）：x 方向 28px/480、y 方向 18px/672（在 demo 的 480×672 卡上）；
 * - 距离缩放：1 + distance * 0.12（−1..1 → 0.88..1.12）。
 */

/** 视差归一化用的倾角上限（弧度，≈14°）；demo 的最大倾斜。 */
export const PARALLAX_TILT_NORM = 0.25
/** 视差在满幅（tilt 归一化 1）时的水平位移（占卡宽）。 */
export const PARALLAX_SHIFT_X = 28 / 480
/** 视差在满幅时的垂直位移（占卡高）。 */
export const PARALLAX_SHIFT_Y = 18 / 672
/** 距离感满幅（distance ±1）时的缩放增量。 */
export const PARALLAX_SCALE = 0.12

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

export interface ParallaxTilt {
  x: number
  y: number
}

/**
 * 视差位移（内容 UV 的平移量，x = 卡宽比例、y = 卡高比例、y 向上）。
 *
 * 与 demo 的手感一致：卡牌朝某方向倾斜，正视差的层朝同一方向移动；负视差反向。
 * `tilt` 是 app 的旋转角（弧度，x 绕 X 轴 / y 绕 Y 轴；翻面时 y 已减去静止角）。
 */
export function parallaxOffset(tilt: ParallaxTilt, parallax: number): [number, number] {
  const nx = clamp(tilt.y / PARALLAX_TILT_NORM, -1, 1)
  const ny = clamp(tilt.x / PARALLAX_TILT_NORM, -1, 1)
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
