/**
 * 图层「按底图逐像素混合」支持：overlay / color-dodge / hard-light / soft-light / exclusion / lighten。
 *
 * 这些混合依赖「本层之下已经画好的像素」，WebGL 固定混合因子表达不了。做法是**画布快照**：
 * 按绘制顺序分段渲染；遇到特殊混合图层时先把当前画布拷进一张快照纹理
 * （`renderer.copyFramebufferToTexture`，sRGB / 屏幕空间），再单独画这一层；该层的材质变体
 * 在片元里按 `gl_FragCoord / uResolution` 采样快照，在本层颜色与底图之间做混合后直接输出。
 * 之后的图层继续正常叠上去。
 *
 * 因为采样是屏幕空间，倾斜 / 透视 / 翻面天然成立。没有特殊混合图层时调用方**不调用**这里的
 * 编排，仍是一次 `renderer.render(scene, camera)`（零开销、逐像素不变）。
 */
import {
  DataTexture,
  LinearFilter,
  RGBAFormat,
  UnsignedByteType,
  Vector2,
  type Camera,
  type Object3D,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from "three"
import type { BlendMode } from "@prismwright/schema"

/** 需要底图快照的 6 个 CSS 混合模式（顺序即 shader code）。 */
export const BACKDROP_BLEND_MODES = [
  "overlay",
  "color-dodge",
  "hard-light",
  "soft-light",
  "exclusion",
  "lighten",
] as const

export type BackdropBlendMode = (typeof BACKDROP_BLEND_MODES)[number]

const CODES: Record<BackdropBlendMode, number> = {
  overlay: 0,
  "color-dodge": 1,
  "hard-light": 2,
  "soft-light": 3,
  exclusion: 4,
  lighten: 5,
}

/** 该混合模式是否需要底图快照。 */
export function isBackdropBlend(mode: BlendMode): mode is BackdropBlendMode {
  return (BACKDROP_BLEND_MODES as readonly string[]).includes(mode)
}

/** 混合模式 → shader code（0..5，与 `shaders/layer.ts` 的 BACKDROP_BLEND 分支一致）。 */
export function backdropBlendCode(mode: BackdropBlendMode): number {
  return CODES[mode]
}

/** 画布快照（一张 sRGB 纹理 + 当前绘制缓冲尺寸）。材质持有同一份引用，尺寸变化就地更新。 */
export interface BackdropSnapshot {
  texture: Texture
  resolution: Vector2
}

/** 创建空的快照槽位（首次渲染前 1×1；`syncBackdropSnapshot` 按绘制缓冲扩容）。 */
export function createBackdropSnapshot(): BackdropSnapshot {
  const texture = new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat, UnsignedByteType)
  texture.magFilter = LinearFilter
  texture.minFilter = LinearFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  return { texture, resolution: new Vector2(1, 1) }
}

/** 让快照尺寸跟上 renderer 的绘制缓冲（尺寸变化时重分配数据并标脏）。 */
export function syncBackdropSnapshot(
  renderer: WebGLRenderer,
  snapshot: BackdropSnapshot,
): void {
  const size = renderer.getDrawingBufferSize(new Vector2())
  const w = Math.max(1, Math.round(size.x))
  const h = Math.max(1, Math.round(size.y))
  snapshot.resolution.set(w, h)
  const image = snapshot.texture.image as { data: Uint8Array; width: number; height: number }
  if (image.width === w && image.height === h) return
  image.data = new Uint8Array(w * h * 4)
  image.width = w
  image.height = h
  snapshot.texture.dispose()
  snapshot.texture.needsUpdate = true
}

/** 渲染序列中的一项（按绘制顺序传入；`blend` 决定是否需要快照）。 */
export interface BackdropRenderItem {
  object: Object3D
  blend: BlendMode
}

/**
 * 按绘制序分段渲染，遇到底图混合图层时快照 + 单独画它。
 *
 * @param renderer - 渲染器（当前 renderTarget 应为 null / 画布）。
 * @param scene - 主场景（transform 等由调用方先设好）。
 * @param camera - 与主场景同一相机。
 * @param items - 可见面的全部可绘制对象，按绘制顺序排好。
 * @param snapshot - 复用同一张快照（每次特殊层前覆写）。
 */
export function renderWithBackdropBlends(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  items: readonly BackdropRenderItem[],
  snapshot: BackdropSnapshot,
): void {
  const savedVisible = items.map((it) => it.object.visible)
  const prevAutoClear = renderer.autoClear
  const prevTarget = renderer.getRenderTarget()

  const showOnly = (indices: readonly number[]): void => {
    const inSegment = new Set(indices)
    for (let i = 0; i < items.length; i++) {
      items[i].object.visible = savedVisible[i] && inSegment.has(i)
    }
  }

  renderer.setRenderTarget(null)
  renderer.autoClear = false
  try {
    // 只清一次（与原 `renderer.render` 的自动清屏等价）；后续分段共用颜色 / 深度缓冲。
    renderer.clear()

    let segment: number[] = []
    const flushSegment = (): void => {
      if (segment.length === 0) return
      showOnly(segment)
      renderer.render(scene, camera)
      segment = []
    }

    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      if (!isBackdropBlend(item.blend)) {
        segment.push(i)
        continue
      }
      // 特殊层：先把前面的普通段画到画布，快照，再单独画这一层。
      flushSegment()
      if (!savedVisible[i]) continue
      syncBackdropSnapshot(renderer, snapshot)
      renderer.copyFramebufferToTexture(snapshot.texture)
      showOnly([i])
      renderer.render(scene, camera)
    }
    flushSegment()
  } finally {
    for (let i = 0; i < items.length; i++) items[i].object.visible = savedVisible[i]
    renderer.setRenderTarget(prevTarget)
    renderer.autoClear = prevAutoClear
  }
}
