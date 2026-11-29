/**
 * 统一解析 schema 里的十六进制颜色。
 *
 * three 的 `Color` 只接受 3 / 6 位十六进制：`#rrggbbaa` 会被判为非法，`setStyle` 只打一条
 * 警告、颜色保持调用前的值（通常是黑色）。取色器在透明度 < 100% 时会写 8 位色值，于是
 * 「带透明度的颜色不显示」。颜色自身的透明度由各自的 uniform 承载（如色标的
 * `uColorAlphas`、bump 的 `uBumpLightAlpha`），不进入 `Color`，所以这里统一剥掉末字节。
 */
import { Color } from "three"

export function colorFromHex(value: string | null | undefined, fallback = "#000000"): Color {
  const body = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.exec(value ?? "")?.[1]
  if (!body) return new Color(fallback)
  return new Color(`#${body.length === 8 ? body.slice(0, 6) : body}`)
}
