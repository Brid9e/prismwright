/**
 * 纯 JS 的 GIF 编码（gifenc），替代 ffmpeg 的 `palettegen` / `paletteuse` 两遍流程。
 *
 * 帧是帧渲染器产出的 PNG Blob，这里解码成像素后直接编码，全程不落临时文件：
 * - 第一遍：从均匀抽样的帧里统计**全局调色板**（透明背景保留透明索引），
 *   与 ffmpeg 的 `palettegen` 一样避免逐帧调色板造成的闪烁与体积膨胀；
 * - 第二遍：逐帧映射到调色板并写入。开抖动时用 Floyd–Steinberg 误差扩散，
 *   对应原来 `paletteuse=dither=sierra2_4a` 的观感。
 *
 * 注意：GIF 只有 1 位透明（alpha < 128 记全透明），与 ffmpeg 的 `alpha_threshold=128` 一致。
 */
import { GIFEncoder, applyPalette, quantize } from "gifenc"

export interface GifEncodeOptions {
  width: number
  height: number
  fps: number
  /** 调色板色数（2–256）。 */
  colors: number
  dither: boolean
  transparent: boolean
}

/** 统计调色板时最多抽样多少帧（越多样本越准，但更慢）。 */
const SAMPLE_FRAMES = 12
/** 抽样像素的步长（每 N 个像素取一个）。 */
const PIXEL_STRIDE = 4

/** 把 PNG 帧解成 RGBA 像素；保留原始 alpha。 */
async function framePixels(blob: Blob, width: number, height: number): Promise<Uint8ClampedArray> {
  const bitmap = await createImageBitmap(blob, {
    premultiplyAlpha: "none",
    colorSpaceConversion: "none",
  })
  try {
    const canvas = new OffscreenCanvas(width, height)
    const ctx = canvas.getContext("2d", { willReadFrequently: true })
    if (!ctx) throw new Error("GIF 编码：无法创建离屏画布")
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(bitmap, 0, 0, width, height)
    return ctx.getImageData(0, 0, width, height).data
  } finally {
    bitmap.close()
  }
}

/** 从抽样帧里拼出一块用于量化的像素样本。 */
async function buildPalette(
  frames: readonly Blob[],
  opts: GifEncodeOptions,
): Promise<number[][]> {
  const step = Math.max(1, Math.floor(frames.length / SAMPLE_FRAMES))
  const samples: Uint8ClampedArray[] = []
  for (let i = 0; i < frames.length; i += step) {
    samples.push(await framePixels(frames[i], opts.width, opts.height))
  }

  const pixelsPerFrame = Math.ceil((opts.width * opts.height) / PIXEL_STRIDE)
  const sample = new Uint8ClampedArray(samples.length * pixelsPerFrame * 4)
  let offset = 0
  for (const rgba of samples) {
    for (let p = 0; p + 3 < rgba.length && offset + 3 < sample.length; p += 4 * PIXEL_STRIDE) {
      sample[offset++] = rgba[p]
      sample[offset++] = rgba[p + 1]
      sample[offset++] = rgba[p + 2]
      sample[offset++] = rgba[p + 3]
    }
  }

  const colors = Math.min(256, Math.max(2, Math.round(opts.colors)))
  return opts.transparent
    ? quantize(sample, colors, { format: "rgba4444", oneBitAlpha: true })
    : quantize(sample, colors, { format: "rgb565" })
}

/** 保证透明调色板里有一个 alpha < 128 的索引；没有就补一个（最多 256 色）。 */
function ensureTransparentIndex(palette: number[][]): number {
  const found = palette.findIndex((c) => c.length > 3 && c[3] < 128)
  if (found >= 0) return found
  if (palette.length < 256) {
    palette.push([0, 0, 0, 0])
    return palette.length - 1
  }
  return 0
}

/**
 * 抖动映射：Floyd–Steinberg 误差扩散。
 *
 * gifenc 自带的 `applyPalette` 不做抖动。这里用 RGB565 查找表缓存最近色，
 * 再把量化误差按 7/16、3/16、5/16、1/16 扩散到邻域，观感更细腻。
 */
function applyPaletteDithered(
  rgba: Uint8ClampedArray,
  palette: number[][],
  width: number,
  height: number,
  transparentIndex: number,
): Uint8Array {
  const out = new Uint8Array(width * height)
  const candidates: number[] = []
  for (let i = 0; i < palette.length; i++) if (i !== transparentIndex) candidates.push(i)

  const cache = new Int32Array(65536).fill(-1)
  const nearest = (r: number, g: number, b: number): number => {
    const key = ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3)
    const hit = cache[key]
    if (hit >= 0) return hit
    let best = candidates[0] ?? 0
    let bestDistance = Infinity
    for (const i of candidates) {
      const c = palette[i]
      const dr = r - c[0]
      const dg = g - c[1]
      const db = b - c[2]
      const d = dr * dr + dg * dg + db * db
      if (d < bestDistance) {
        bestDistance = d
        best = i
      }
    }
    cache[key] = best
    return best
  }

  let current = new Float32Array(width * 3)
  let next = new Float32Array(width * 3)
  for (let y = 0; y < height; y++) {
    next.fill(0)
    const row = y * width * 4
    for (let x = 0; x < width; x++) {
      const i = row + x * 4
      if (rgba[i + 3] < 128) {
        out[y * width + x] = transparentIndex
        continue
      }
      const r = Math.max(0, Math.min(255, rgba[i] + current[x * 3]))
      const g = Math.max(0, Math.min(255, rgba[i + 1] + current[x * 3 + 1]))
      const b = Math.max(0, Math.min(255, rgba[i + 2] + current[x * 3 + 2]))
      const index = nearest(r, g, b)
      out[y * width + x] = index

      const c = palette[index]
      const er = r - c[0]
      const eg = g - c[1]
      const eb = b - c[2]
      if (x + 1 < width) {
        current[(x + 1) * 3] += (er * 7) / 16
        current[(x + 1) * 3 + 1] += (eg * 7) / 16
        current[(x + 1) * 3 + 2] += (eb * 7) / 16
      }
      if (y + 1 < height) {
        if (x > 0) {
          next[(x - 1) * 3] += (er * 3) / 16
          next[(x - 1) * 3 + 1] += (eg * 3) / 16
          next[(x - 1) * 3 + 2] += (eb * 3) / 16
        }
        next[x * 3] += (er * 5) / 16
        next[x * 3 + 1] += (eg * 5) / 16
        next[x * 3 + 2] += (eb * 5) / 16
        if (x + 1 < width) {
          next[(x + 1) * 3] += er / 16
          next[(x + 1) * 3 + 1] += eg / 16
          next[(x + 1) * 3 + 2] += eb / 16
        }
      }
    }
    const swap = current
    current = next
    next = swap
  }
  return out
}

/**
 * 把一串 PNG 帧编码成 GIF。
 *
 * @param frames - 帧渲染器产出的 PNG Blob（宽高固定）。
 * @param opts - 尺寸 / 帧率 / 色数 / 抖动 / 透明。
 * @returns GIF 文件字节。
 */
export async function encodeGif(
  frames: readonly Blob[],
  opts: GifEncodeOptions,
): Promise<Uint8Array> {
  if (frames.length === 0) throw new Error("GIF 编码：没有可编码的帧")
  const palette = await buildPalette(frames, opts)
  const transparentIndex = opts.transparent ? ensureTransparentIndex(palette) : -1
  const format = opts.transparent ? "rgba4444" : "rgb565"
  const delay = Math.max(20, Math.round(1000 / Math.max(1, opts.fps)))
  const gif = GIFEncoder()

  for (let i = 0; i < frames.length; i++) {
    const rgba = await framePixels(frames[i], opts.width, opts.height)
    const index = opts.dither
      ? applyPaletteDithered(rgba, palette, opts.width, opts.height, transparentIndex)
      : applyPalette(rgba, palette, format)
    gif.writeFrame(index, opts.width, opts.height, {
      // 全局调色板只在第一帧写入；后续帧复用（体积更小、颜色稳定）。
      ...(i === 0 ? { palette } : {}),
      ...(i === 0 ? { repeat: 0 } : {}),
      delay,
      ...(opts.transparent ? { transparent: true, transparentIndex } : {}),
    })
  }

  gif.finish()
  return gif.bytes()
}
