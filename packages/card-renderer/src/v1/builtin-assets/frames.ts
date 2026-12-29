/**
 * 边框类素材（透明底彩色矢量图）：角饰 + 边框线，四角对称。
 */
import { CYAN_DEFS, GOLD_DEFS, VIEW_H, VIEW_W, corners, n, svgDoc } from "./svg"

/** 金色 Art-Deco：双线阶梯边框 + 扇形角饰。 */
export function frameDecoGold(): string {
  const border =
    `<rect x="22" y="22" width="${VIEW_W - 44}" height="${VIEW_H - 44}" rx="14" fill="none" ` +
    `stroke="url(#gold)" stroke-width="3"/>` +
    `<rect x="34" y="34" width="${VIEW_W - 68}" height="${VIEW_H - 68}" rx="8" fill="none" ` +
    `stroke="url(#gold)" stroke-width="1.2" opacity="0.8"/>`
  const corner =
    `<g fill="none" stroke="url(#gold)" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="M 22 118 V 58 L 58 22 H 118" stroke-width="3"/>` +
    `<path d="M 40 128 V 66 L 66 40 H 128" stroke-width="1.4" opacity="0.85"/>` +
    `<path d="M 56 56 L 112 56 M 56 56 L 56 112 M 56 56 L 96 32 M 56 56 L 32 96" stroke-width="1.2" opacity="0.85"/>` +
    `<path d="M 56 56 L 88 88 M 56 56 L 88 24 M 56 56 L 24 88" stroke-width="1" opacity="0.55"/>` +
    `<circle cx="56" cy="56" r="7" fill="url(#gold)" stroke="none"/>` +
    `<rect x="144" y="16" width="12" height="12" transform="rotate(45 150 22)" fill="url(#gold)" stroke="none"/>` +
    `<rect x="16" y="144" width="12" height="12" transform="rotate(45 22 150)" fill="url(#gold)" stroke="none"/>` +
    `</g>`
  const beads = Array.from({ length: 6 }, (_, k) => {
    const x = 200 + k * 20
    return (
      `<circle cx="${x}" cy="22" r="2" fill="url(#gold)"/>` +
      `<circle cx="${x}" cy="${VIEW_H - 22}" r="2" fill="url(#gold)"/>` +
      `<circle cx="22" cy="${n(210 + k * 46.6)}" r="2" fill="url(#gold)"/>` +
      `<circle cx="${VIEW_W - 22}" cy="${n(210 + k * 46.6)}" r="2" fill="url(#gold)"/>`
    )
  }).join("")
  return svgDoc(border + corners(corner) + beads, { defs: GOLD_DEFS })
}

/** 古典金色卷草：圆角双线框 + 贝塞尔卷曲角花 + 边珠。 */
export function frameClassicGold(): string {
  const border =
    `<rect x="20" y="20" width="${VIEW_W - 40}" height="${VIEW_H - 40}" rx="8" fill="none" ` +
    `stroke="url(#gold)" stroke-width="2.6"/>` +
    `<rect x="34" y="34" width="${VIEW_W - 68}" height="${VIEW_H - 68}" rx="16" fill="none" ` +
    `stroke="url(#gold)" stroke-width="1" opacity="0.65"/>`
  const corner =
    `<g fill="none" stroke="url(#gold)" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="M 20 150 C 20 96 28 50 66 34 C 96 21 128 38 124 62 C 121 80 96 86 86 70 ` +
    `C 78 57 90 44 102 52" stroke-width="3.2"/>` +
    `<path d="M 150 20 C 96 20 50 28 34 66 C 21 96 38 128 62 124 C 80 121 86 96 70 86 ` +
    `C 57 78 44 90 52 102" stroke-width="3.2"/>` +
    `<path d="M 30 72 C 38 52 52 38 72 30" stroke-width="1.2" opacity="0.7"/>` +
    `<path d="M 78 42 C 86 34 100 36 102 46" stroke-width="1.2" opacity="0.85"/>` +
    `<circle cx="57" cy="57" r="5.5" fill="url(#gold)" stroke="none"/>` +
    `<path d="M 112 46 C 118 38 130 38 136 44" stroke-width="1.2" opacity="0.8"/>` +
    `</g>`
  const beads = Array.from({ length: 7 }, (_, k) => {
    const top = 130 + k * 40
    return (
      `<circle cx="${n(top)}" cy="20" r="2.2" fill="url(#gold)"/>` +
      `<circle cx="${n(top)}" cy="${VIEW_H - 20}" r="2.2" fill="url(#gold)"/>` +
      `<circle cx="20" cy="${n(210 + k * 46.6)}" r="2.2" fill="url(#gold)"/>` +
      `<circle cx="${VIEW_W - 20}" cy="${n(210 + k * 46.6)}" r="2.2" fill="url(#gold)"/>`
    )
  }).join("")
  return svgDoc(border + corners(corner) + beads, { defs: GOLD_DEFS })
}

/** 星月金边：弯月 + 四角星角饰，圆角边框。 */
export function frameCelestialGold(): string {
  const border =
    `<rect x="24" y="24" width="${VIEW_W - 48}" height="${VIEW_H - 48}" rx="22" fill="none" ` +
    `stroke="url(#gold)" stroke-width="2.4"/>` +
    `<rect x="38" y="38" width="${VIEW_W - 76}" height="${VIEW_H - 76}" rx="14" fill="none" ` +
    `stroke="url(#gold)" stroke-width="1" opacity="0.7"/>`
  const corner =
    `<g>` +
    `<path d="M 78 20 A 48 48 0 1 0 136 78 A 38 38 0 1 1 78 20 Z" fill="url(#gold)"/>` +
    `<path d="${"M 158 30 Q 158 46 174 46 Q 158 46 158 62 Q 158 46 142 46 Q 158 46 158 30 Z"}" fill="url(#gold)"/>` +
    `<circle cx="126" cy="92" r="2.2" fill="url(#gold)"/>` +
    `<circle cx="176" cy="76" r="1.8" fill="url(#gold)" opacity="0.85"/>` +
    `<circle cx="98" cy="122" r="1.6" fill="url(#gold)" opacity="0.8"/>` +
    `</g>`
  const dots = Array.from({ length: 9 }, (_, k) => {
    const x = 200 + k * 12.5
    return (
      `<circle cx="${n(x)}" cy="24" r="1.5" fill="url(#gold)" opacity="0.8"/>` +
      `<circle cx="${n(x)}" cy="${VIEW_H - 24}" r="1.5" fill="url(#gold)" opacity="0.8"/>` +
      `<circle cx="24" cy="${n(200 + k * 37.5)}" r="1.5" fill="url(#gold)" opacity="0.8"/>` +
      `<circle cx="${VIEW_W - 24}" cy="${n(200 + k * 37.5)}" r="1.5" fill="url(#gold)" opacity="0.8"/>`
    )
  }).join("")
  return svgDoc(border + corners(corner) + dots, { defs: GOLD_DEFS })
}

/** 科技切角青边：八边形切角双线框 + 电路折线与节点。 */
export function frameTechCyan(): string {
  const border =
    `<path d="M 56 22 H 444 L 478 56 V 644 L 444 678 H 56 L 22 644 V 56 Z" fill="none" ` +
    `stroke="url(#cyan)" stroke-width="2.4"/>` +
    `<path d="M 70 38 H 430 L 462 70 V 630 L 430 662 H 70 L 38 630 V 70 Z" fill="none" ` +
    `stroke="url(#cyan)" stroke-width="1" opacity="0.5"/>`
  const corner =
    `<g fill="none" stroke="url(#cyan)" stroke-linecap="square" stroke-linejoin="miter">` +
    `<path d="M 40 112 V 50 L 50 40 H 112" stroke-width="4.5"/>` +
    `<path d="M 22 150 H 132 V 164 H 178" stroke-width="1.6" opacity="0.85"/>` +
    `<circle cx="186" cy="164" r="5.5" stroke-width="1.6"/>` +
    `<circle cx="186" cy="164" r="1.8" fill="url(#cyan)" stroke="none"/>` +
    `<path d="M 150 22 V 118 H 164 V 150" stroke-width="1.4" opacity="0.7"/>` +
    `<circle cx="164" cy="158" r="4" stroke-width="1.4" opacity="0.9"/>` +
    `<path d="M 38 190 H 64 M 54 204 H 108" stroke-width="1.2" opacity="0.6"/>` +
    `<rect x="66" y="66" width="10" height="10" fill="url(#cyan)" stroke="none" opacity="0.9"/>` +
    `</g>`
  return svgDoc(border + corners(corner), { defs: CYAN_DEFS })
}

/** 花叶金边：八瓣角花 + 叶形边饰 + 圆弧扇贝边。 */
export function frameFloralGold(): string {
  const border =
    `<rect x="20" y="20" width="${VIEW_W - 40}" height="${VIEW_H - 40}" rx="24" fill="none" ` +
    `stroke="url(#gold)" stroke-width="3"/>` +
    `<rect x="36" y="36" width="${VIEW_W - 72}" height="${VIEW_H - 72}" rx="14" fill="none" ` +
    `stroke="url(#gold)" stroke-width="1.2" opacity="0.75"/>`
  const petals = Array.from({ length: 8 }, (_, k) => {
    const deg = k * 45
    return (
      `<ellipse cx="64" cy="42" rx="8.5" ry="19" fill="url(#gold)" opacity="0.9" ` +
      `transform="rotate(${deg} 64 64)"/>`
    )
  }).join("")
  const corner =
    `<g>` +
    petals +
    `<circle cx="64" cy="64" r="8" fill="url(#gold)"/>` +
    `<circle cx="64" cy="64" r="4" fill="#fff6d8"/>` +
    `<path d="M 108 28 C 126 18 146 20 158 30 C 144 42 124 42 108 28 Z" fill="url(#gold)" opacity="0.85"/>` +
    `<path d="M 28 108 C 18 126 20 146 30 158 C 42 144 42 124 28 108 Z" fill="url(#gold)" opacity="0.85"/>` +
    `<path d="M 162 30 C 186 30 206 34 226 34 M 30 162 C 30 186 34 206 34 226" ` +
    `fill="none" stroke="url(#gold)" stroke-width="1.2" opacity="0.65"/>` +
    `</g>`
  const scallops = Array.from({ length: 11 }, (_, k) => {
    const x = 54 + k * 39.2
    return (
      `<path d="M ${n(x)} 36 q 15.6 18 31.2 0" fill="none" stroke="url(#gold)" stroke-width="1.1" opacity="0.6"/>` +
      `<path d="M ${n(x)} ${VIEW_H - 36} q 15.6 -18 31.2 0" fill="none" stroke="url(#gold)" stroke-width="1.1" opacity="0.6"/>`
    )
  }).join("")
  return svgDoc(border + corners(corner) + scallops, { defs: GOLD_DEFS })
}
