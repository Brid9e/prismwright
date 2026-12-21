/**
 * 蒙版类素材：白底黑饰。配合图蒙版默认 `line` 模式（暗部权重 1）即只保留饰纹区域，
 * 也可切 `fill` / `invert` 得到反相裁切。
 */
import { CX, CY, VIEW_H, VIEW_W, corners, n, svgDoc } from "./svg"

const maskDoc = (body: string) => svgDoc(body, { background: "#ffffff" })
const INK = "#000000"

/** 装饰边框蒙版：边框线 + 卷草角花 + 边珠。 */
export function maskOrnateFrame(): string {
  const border =
    `<rect x="22" y="22" width="${VIEW_W - 44}" height="${VIEW_H - 44}" rx="10" fill="none" ` +
    `stroke="${INK}" stroke-width="6"/>` +
    `<rect x="44" y="44" width="${VIEW_W - 88}" height="${VIEW_H - 88}" rx="6" fill="none" ` +
    `stroke="${INK}" stroke-width="2.5"/>`
  const corner =
    `<g fill="none" stroke="${INK}" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="M 22 150 C 22 96 30 50 68 34 C 98 21 130 38 126 62 C 123 80 98 86 88 70 ` +
    `C 80 57 92 44 104 52" stroke-width="6"/>` +
    `<path d="M 150 22 C 96 22 50 30 34 68 C 21 98 38 130 62 126 C 80 123 86 98 70 88 ` +
    `C 57 80 44 92 52 104" stroke-width="6"/>` +
    `<circle cx="60" cy="60" r="11" fill="${INK}" stroke="none"/>` +
    `</g>`
  const beads = Array.from({ length: 9 }, (_, k) => {
    const x = 190 + k * 15
    return (
      `<circle cx="${n(x)}" cy="22" r="5" fill="${INK}"/>` +
      `<circle cx="${n(x)}" cy="${VIEW_H - 22}" r="5" fill="${INK}"/>` +
      `<circle cx="22" cy="${n(190 + k * 40)}" r="5" fill="${INK}"/>` +
      `<circle cx="${VIEW_W - 22}" cy="${n(190 + k * 40)}" r="5" fill="${INK}"/>`
    )
  }).join("")
  return maskDoc(border + corners(corner) + beads)
}

/** 四角扇形蒙版：每个角一把放射花瓣扇。 */
export function maskCornerFans(): string {
  const petals = Array.from({ length: 9 }, (_, k) => {
    const deg = 5 + k * 10
    const len = k % 2 === 0 ? 172 : 132
    return (
      `<path d="M 0 0 L ${len} -11 Q ${len + 26} 0 ${len} 11 Z" ` +
        `transform="rotate(${deg})" fill="${INK}"/>`
    )
  }).join("")
  const corner =
    `<g>` +
    petals +
    `<circle cx="0" cy="0" r="54" fill="${INK}"/>` +
    `<circle cx="34" cy="34" r="8" fill="#ffffff"/>` +
    `<circle cx="88" cy="24" r="5" fill="#ffffff"/>` +
    `<circle cx="24" cy="88" r="5" fill="#ffffff"/>` +
    `</g>`
  return maskDoc(corners(corner))
}

/** 放射光芒蒙版：中心黑盘 + 长短交替的放射光芒。 */
export function maskSunburstRays(): string {
  const rays: string[] = []
  for (let k = 0; k < 36; k++) {
    const a = (k / 36) * Math.PI * 2
    const a1 = a - 0.045
    const a2 = a + 0.045
    const r = k % 2 === 0 ? 620 : 380
    rays.push(
      `<path d="M ${n(CX + Math.cos(a1) * 70)} ${n(CY + Math.sin(a1) * 70)} ` +
        `L ${n(CX + Math.cos(a) * r)} ${n(CY + Math.sin(a) * r)} ` +
        `L ${n(CX + Math.cos(a2) * 70)} ${n(CY + Math.sin(a2) * 70)} Z" fill="${INK}"/>`,
    )
  }
  return maskDoc(
    rays.join("") +
      `<circle cx="${CX}" cy="${CY}" r="82" fill="${INK}"/>` +
      `<circle cx="${CX}" cy="${CY}" r="50" fill="#ffffff"/>` +
      `<circle cx="${CX}" cy="${CY}" r="26" fill="${INK}"/>`,
  )
}

/** 祥云蒙版：黑色实心如意云头按行错位排布。 */
export function maskCloudScroll(): string {
  const cloud =
    `<g fill="${INK}">` +
    `<path d="M -52 18 C -52 -6 -26 -16 -8 -4 C 4 -24 40 -22 42 4 C 62 2 66 16 56 24 ` +
    `L -54 24 C -68 22 -68 14 -52 18 Z"/>` +
    `<path d="M -34 12 C -36 2 -24 -6 -14 0 C -8 -10 8 -10 12 0 C 12 8 2 10 -2 4 ` +
    `C -6 2 -12 4 -12 10 C -12 16 -22 16 -24 12 Z" fill="#ffffff"/>` +
    `<path d="M 20 12 C 26 4 38 4 38 12 C 38 18 28 20 24 14 C 22 12 26 10 28 12 Z" fill="#ffffff"/>` +
    `</g>`
  const parts: string[] = []
  for (let r = 0; r < 5; r++) {
    const y = 92 + r * 132
    const offset = r % 2 === 0 ? 0 : 100
    for (let c = -1; c <= 3; c++) {
      const x = 50 + c * 200 + offset
      const flip = (r + c) % 2 === 0 ? 1 : -1
      parts.push(
        `<g transform="translate(${n(x)} ${n(y)}) scale(${flip * 1.25} 1.25)">${cloud}</g>`,
      )
    }
  }
  return maskDoc(parts.join(""))
}

/** 半调圆点蒙版：左下小、右上大的黑色网点。 */
export function maskHalftoneDots(): string {
  const parts: string[] = []
  const step = 26
  for (let y = step / 2; y < VIEW_H; y += step) {
    for (let x = step / 2; x < VIEW_W; x += step) {
      const t = 1 - ((x / VIEW_W) * 0.55 + (y / VIEW_H) * 0.45)
      const r = 0.8 + 8.2 * Math.pow(t, 1.6)
      parts.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${INK}"/>`)
    }
  }
  return maskDoc(parts.join(""))
}

/** 菱形格蒙版：较粗的黑色菱格线。 */
export function maskDiamondLattice(): string {
  const parts: string[] = []
  const step = 44
  for (let c = -VIEW_H; c <= VIEW_W + VIEW_H; c += step) {
    parts.push(
      `<line x1="${c}" y1="0" x2="${c + VIEW_H}" y2="${VIEW_H}" stroke="${INK}" stroke-width="4"/>`,
      `<line x1="${c + VIEW_H}" y1="0" x2="${c}" y2="${VIEW_H}" stroke="${INK}" stroke-width="4"/>`,
    )
  }
  return maskDoc(parts.join(""))
}
