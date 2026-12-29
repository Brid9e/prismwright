/**
 * 花纹类素材（透明底彩色矢量图）：整幅铺满卡面的装饰纹样。
 */
import {
  CX,
  CY,
  CYAN_DEFS,
  GOLD_DEFS,
  VIEW_H,
  VIEW_W,
  n,
  seeded,
  starPath,
  svgDoc,
} from "./svg"

/** 金色扭索纹：多股相位错开的正弦曲线。 */
export function patternGuillocheGold(): string {
  const paths: string[] = []
  for (let band = -4; band <= 4; band++) {
    const base = CY + band * 76
    let d = ""
    for (let x = 0; x <= VIEW_W; x += 10) {
      const t = (x / VIEW_W) * Math.PI * 2
      const y =
        base +
        Math.sin(t * 3 + band * 0.9) * 24 +
        Math.sin(t * 7 - band * 0.6) * 9
      d += `${x === 0 ? "M" : "L"} ${n(x)} ${n(y)} `
    }
    const strong = band % 2 === 0
    paths.push(
      `<path d="${d.trim()}" fill="none" stroke="url(#gold)" ` +
        `stroke-width="${strong ? 1.3 : 0.9}" opacity="${strong ? 0.85 : 0.5}"/>`,
    )
  }
  return svgDoc(paths.join(""), { defs: GOLD_DEFS })
}

/** 金色星芒：中心放射长短射线 + 同心环。 */
export function patternSunburstGold(): string {
  const parts: string[] = []
  for (let k = 0; k < 48; k++) {
    const a = (k / 48) * Math.PI * 2
    const long = k % 2 === 0
    const r1 = 26
    const r2 = long ? 560 : 300
    parts.push(
      `<line x1="${n(CX + Math.cos(a) * r1)}" y1="${n(CY + Math.sin(a) * r1)}" ` +
        `x2="${n(CX + Math.cos(a) * r2)}" y2="${n(CY + Math.sin(a) * r2)}" ` +
        `stroke="url(#gold)" stroke-width="${long ? 2.4 : 1.1}" ` +
        `opacity="${long ? 0.85 : 0.42}" stroke-linecap="round"/>`,
    )
  }
  parts.push(
    `<circle cx="${CX}" cy="${CY}" r="88" fill="none" stroke="url(#gold)" stroke-width="1.4" opacity="0.7"/>`,
    `<circle cx="${CX}" cy="${CY}" r="70" fill="none" stroke="url(#gold)" stroke-width="1" opacity="0.5" stroke-dasharray="4 6"/>`,
    `<circle cx="${CX}" cy="${CY}" r="24" fill="url(#gold)" opacity="0.9"/>`,
    `<circle cx="${CX}" cy="${CY}" r="12" fill="none" stroke="#fff6d8" stroke-width="2"/>`,
  )
  return svgDoc(parts.join(""), { defs: GOLD_DEFS })
}

/** 祥云纹：如意云头按行错位排布。 */
export function patternXiangyunGold(): string {
  const cloud =
    `<g fill="url(#gold)" fill-opacity="0.13" stroke="url(#gold)" stroke-linejoin="round">` +
    `<path d="M -52 18 C -52 -6 -26 -16 -8 -4 C 4 -24 40 -22 42 4 C 62 2 66 16 56 24 ` +
    `L -54 24 C -68 22 -68 14 -52 18 Z" stroke-width="2.4"/>` +
    `<path d="M -34 12 C -36 2 -24 -6 -14 0 C -8 -10 8 -10 12 0 C 12 8 2 10 -2 4" ` +
    `fill="none" stroke-width="1.8" stroke-linecap="round"/>` +
    `<path d="M 20 12 C 26 4 38 4 38 12 C 38 18 28 20 24 14" fill="none" ` +
    `stroke-width="1.5" stroke-linecap="round"/>` +
    `</g>`
  const parts: string[] = []
  const rows = 6
  for (let r = 0; r < rows; r++) {
    const y = 64 + r * 116
    const offset = r % 2 === 0 ? 0 : 83
    for (let c = -1; c <= 3; c++) {
      const x = 42 + c * 166 + offset
      const flip = (r + c) % 2 === 0 ? 1 : -1
      parts.push(
        `<g transform="translate(${n(x)} ${n(y)}) scale(${flip * 0.92} 0.92)">${cloud}</g>`,
      )
    }
  }
  return svgDoc(parts.join(""), { defs: GOLD_DEFS })
}

/** 青海波纹：重叠的半圆同心弧。 */
export function patternSeigaihaGold(): string {
  const R = 46
  const parts: string[] = []
  let row = 0
  for (let y = 12; y <= VIEW_H + R; y += R, row++) {
    const offset = row % 2 === 0 ? 0 : R
    for (let x = offset - R; x <= VIEW_W + R; x += R * 2) {
      for (const r of [R, 32, 18]) {
        parts.push(
          `<path d="M ${n(x - r)} ${n(y)} A ${r} ${r} 0 0 1 ${n(x + r)} ${n(y)}" ` +
            `fill="none" stroke="url(#gold)" stroke-width="${r === R ? 1.8 : 1.1}" ` +
            `opacity="${r === R ? 0.85 : 0.6}"/>`,
        )
      }
    }
  }
  return svgDoc(parts.join(""), { defs: GOLD_DEFS })
}

/** 菱形格：两组对角细线交织成菱格。 */
export function patternDiamondLattice(): string {
  const parts: string[] = []
  const step = 50
  for (let c = -VIEW_H; c <= VIEW_W + VIEW_H; c += step) {
    parts.push(
      `<line x1="${c}" y1="0" x2="${c + VIEW_H}" y2="${VIEW_H}" ` +
        `stroke="url(#gold)" stroke-width="${((c + VIEW_H) / step) % 4 === 0 ? 1.6 : 0.8}" ` +
        `opacity="${((c + VIEW_H) / step) % 4 === 0 ? 0.8 : 0.45}"/>`,
      `<line x1="${c + VIEW_H}" y1="0" x2="${c}" y2="${VIEW_H}" ` +
        `stroke="url(#gold)" stroke-width="${((c + VIEW_H) / step) % 4 === 0 ? 1.6 : 0.8}" ` +
        `opacity="${((c + VIEW_H) / step) % 4 === 0 ? 0.8 : 0.45}"/>`,
    )
  }
  return svgDoc(parts.join(""), { defs: GOLD_DEFS })
}

/** 半调圆点：左上小、右下大的渐变网点。 */
export function patternHalftoneDots(): string {
  const parts: string[] = []
  const step = 26
  for (let y = step / 2; y < VIEW_H; y += step) {
    for (let x = step / 2; x < VIEW_W; x += step) {
      const t = (x / VIEW_W) * 0.5 + (y / VIEW_H) * 0.5
      const r = 0.8 + 7.4 * Math.pow(t, 1.7)
      parts.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="url(#gold)" opacity="0.9"/>`)
    }
  }
  return svgDoc(parts.join(""), { defs: GOLD_DEFS })
}

/** 电路纹：正交走线 + 焊盘节点（确定性随机）。 */
export function patternCircuitCyan(): string {
  const rand = seeded(7)
  const snap = (v: number) => Math.round(v / 20) * 20
  const parts: string[] = []
  for (let k = 0; k < 22; k++) {
    let x = snap(40 + rand() * 420)
    let y = snap(40 + rand() * 620)
    let d = `M ${x} ${y}`
    let horizontal = rand() < 0.5
    const segs = 3 + Math.floor(rand() * 3)
    for (let s = 0; s < segs; s++) {
      const len = (2 + Math.floor(rand() * 5)) * 20
      const dir = rand() < 0.5 ? -1 : 1
      if (horizontal) {
        x = Math.max(20, Math.min(480, x + dir * len))
        d += ` H ${x}`
      } else {
        y = Math.max(20, Math.min(680, y + dir * len))
        d += ` V ${y}`
      }
      horizontal = !horizontal
    }
    const op = 0.55 + rand() * 0.4
    parts.push(
      `<path d="${d}" fill="none" stroke="url(#cyan)" stroke-width="1.6" ` +
        `stroke-linecap="round" stroke-linejoin="round" opacity="${n(op)}"/>`,
      `<circle cx="${x}" cy="${y}" r="5" fill="none" stroke="url(#cyan)" stroke-width="1.6" opacity="${n(op)}"/>`,
      `<circle cx="${x}" cy="${y}" r="1.8" fill="url(#cyan)" opacity="${n(op)}"/>`,
    )
  }
  // 几块芯片状矩形与引脚
  for (const [rx, ry, rw, rh] of [
    [140, 240, 80, 60],
    [330, 470, 70, 50],
    [300, 130, 56, 56],
  ]) {
    parts.push(
      `<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" rx="4" fill="none" ` +
        `stroke="url(#cyan)" stroke-width="1.8" opacity="0.85"/>`,
      `<rect x="${rx + 10}" y="${ry + 10}" width="${rw - 20}" height="${rh - 20}" rx="2" ` +
        `fill="url(#cyan)" opacity="0.12"/>`,
    )
    for (let p = rx + 10; p < rx + rw - 4; p += 14) {
      parts.push(
        `<line x1="${p}" y1="${ry}" x2="${p}" y2="${ry - 8}" stroke="url(#cyan)" stroke-width="1.4" opacity="0.8"/>`,
        `<line x1="${p}" y1="${ry + rh}" x2="${p}" y2="${ry + rh + 8}" stroke="url(#cyan)" stroke-width="1.4" opacity="0.8"/>`,
      )
    }
  }
  return svgDoc(parts.join(""), { defs: CYAN_DEFS })
}

/** 金色四角星点：大小不一的星芒与微尘。 */
export function patternSparklesGold(): string {
  const rand = seeded(11)
  const parts: string[] = []
  for (let k = 0; k < 52; k++) {
    const x = 16 + rand() * (VIEW_W - 32)
    const y = 16 + rand() * (VIEW_H - 32)
    const r = 3 + Math.pow(rand(), 2.2) * 16
    const op = 0.5 + rand() * 0.5
    parts.push(`<path d="${starPath(x, y, r)}" fill="url(#gold)" opacity="${n(op)}"/>`)
  }
  for (let k = 0; k < 36; k++) {
    const x = 10 + rand() * (VIEW_W - 20)
    const y = 10 + rand() * (VIEW_H - 20)
    parts.push(
      `<circle cx="${n(x)}" cy="${n(y)}" r="${n(0.7 + rand() * 1.4)}" fill="url(#gold)" opacity="${n(0.4 + rand() * 0.4)}"/>`,
    )
  }
  return svgDoc(parts.join(""), { defs: GOLD_DEFS })
}

/** 回纹金边：上下左右四条回纹带 + 双线边框。 */
export function patternFretGold(): string {
  const motif = "M 0 40 V 0 H 36 V 32 H 10 V 14 H 26 V 24 H 18"
  const band = (transform: string) =>
    `<g transform="${transform}" fill="none" stroke="url(#gold)" stroke-width="2.4" ` +
    `stroke-linecap="square" stroke-linejoin="miter"><path d="${motif}"/></g>`
  const parts: string[] = []
  const step = 40
  for (let x = 64; x <= 420; x += step) {
    parts.push(band(`translate(${x} 26) scale(0.8)`))
    parts.push(band(`translate(${x} 642) scale(0.8)`))
  }
  for (let y = 68; y <= 600; y += step) {
    parts.push(band(`translate(58 ${y}) rotate(90) scale(0.8)`))
    parts.push(band(`translate(474 ${y + 32}) rotate(-90) scale(0.8)`))
  }
  parts.push(
    `<rect x="14" y="14" width="${VIEW_W - 28}" height="${VIEW_H - 28}" rx="6" fill="none" ` +
      `stroke="url(#gold)" stroke-width="3"/>`,
    `<rect x="60" y="60" width="${VIEW_W - 120}" height="${VIEW_H - 120}" rx="10" fill="none" ` +
      `stroke="url(#gold)" stroke-width="1.2" opacity="0.65"/>`,
  )
  return svgDoc(parts.join(""), { defs: GOLD_DEFS })
}
