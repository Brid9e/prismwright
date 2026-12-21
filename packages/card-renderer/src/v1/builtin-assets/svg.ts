/**
 * 内置图案素材的 SVG 文档工具。
 *
 * 所有素材共用一个 500×700 的卡面比例坐标系（与默认 5:7 卡面一致），输出 640×896 的
 * 位图尺寸（浏览器 / WebView 按 width/height 栅格化，细节足够卡面预览与导出）。
 * 生成函数是纯函数：同一输入恒得同一字符串，便于测试与缓存。
 */
export const VIEW_W = 500
export const VIEW_H = 700
export const CX = VIEW_W / 2
export const CY = VIEW_H / 2
export const SVG_WIDTH = 640
export const SVG_HEIGHT = 896

/** 金色渐变（边框 / 花纹共用）。 */
export const GOLD_DEFS =
  `<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">` +
  `<stop offset="0" stop-color="#fff4c8"/>` +
  `<stop offset="0.28" stop-color="#ecc45c"/>` +
  `<stop offset="0.52" stop-color="#a8742a"/>` +
  `<stop offset="0.76" stop-color="#f3da86"/>` +
  `<stop offset="1" stop-color="#8f5f1e"/>` +
  `</linearGradient>`

/** 青蓝科技渐变。 */
export const CYAN_DEFS =
  `<linearGradient id="cyan" x1="0" y1="0" x2="1" y2="1">` +
  `<stop offset="0" stop-color="#d6fbff"/>` +
  `<stop offset="0.35" stop-color="#5ee7ff"/>` +
  `<stop offset="0.7" stop-color="#2aa6d8"/>` +
  `<stop offset="1" stop-color="#8ff2ff"/>` +
  `</linearGradient>`

export interface SvgDocOptions {
  /** 额外 `<defs>` 内容（渐变等；id 需在文档内唯一）。 */
  defs?: string
  /** 整幅底色；不传 = 透明底。 */
  background?: string
}

/** 包一层 SVG 根节点：统一 xmlns / 尺寸 / viewBox。 */
export function svgDoc(body: string, opts: SvgDocOptions = {}): string {
  const defs = opts.defs ? `<defs>${opts.defs}</defs>` : ""
  const bg = opts.background
    ? `<rect width="${VIEW_W}" height="${VIEW_H}" fill="${opts.background}"/>`
    : ""
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SVG_WIDTH}" height="${SVG_HEIGHT}" ` +
    `viewBox="0 0 ${VIEW_W} ${VIEW_H}">${defs}${bg}${body}</svg>`
  )
}

/** 数字转紧凑字符串（保留至多 1 位小数，去掉多余的 `.0`）。 */
export function n(v: number): string {
  const rounded = Math.round(v * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

/**
 * 四角对称地复用同一份左上角纹样。
 *
 * 注意不能用 90° 旋转：画布是 5:7 长方形，旋转后角会落到画布外；用水平 / 垂直镜像把左上角
 * 纹样映到另外三个角（顶右、底左、底右）。
 */
export function corners(markup: string): string {
  return (
    markup +
    `<g transform="translate(${VIEW_W} 0) scale(-1 1)">${markup}</g>` +
    `<g transform="translate(0 ${VIEW_H}) scale(1 -1)">${markup}</g>` +
    `<g transform="translate(${VIEW_W} ${VIEW_H}) scale(-1 -1)">${markup}</g>`
  )
}

/**
 * 把彩色图案 SVG 转成蒙版用的白底纯黑版本。
 *
 * 同一套图案预设同时供图片与图像蒙版使用：作为蒙版时所有彩色填充 / 描边（含渐变引用）统一改成
 * 纯黑，并在最底下垫一层白色背景；透明度 / 线条粗细等几何属性原样保留。默认「暗线」蒙版模式
 * 下黑色区域保留图层，因此蒙版选的就是图案本身。
 */
export function toMaskSvg(svg: string): string {
  const recolored = svg
    .replace(/(fill|stroke)="url\(#[^)]+\)"/g, '$1="#000000"')
    .replace(/(fill|stroke)="#[0-9a-fA-F]{3,8}"/g, '$1="#000000"')
  const bg = `<rect width="${VIEW_W}" height="${VIEW_H}" fill="#ffffff"/>`
  if (recolored.includes("</defs>")) {
    return recolored.replace("</defs>", `</defs>${bg}`)
  }
  return recolored.replace(/(<svg[^>]*>)/, `$1${bg}`)
}

/** 四角星路径（四个尖角用二次曲线收腰）。 */
export function starPath(x: number, y: number, r: number): string {
  return (
    `M ${n(x)} ${n(y - r)} Q ${n(x)} ${n(y)} ${n(x + r)} ${n(y)} ` +
    `Q ${n(x)} ${n(y)} ${n(x)} ${n(y + r)} Q ${n(x)} ${n(y)} ${n(x - r)} ${n(y)} ` +
    `Q ${n(x)} ${n(y)} ${n(x)} ${n(y - r)} Z`
  )
}

/** 确定性伪随机（mulberry32）：同一 seed 每次生成同一画面。 */
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
