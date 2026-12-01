/**
 * 纯 JS 的 WebM 编码：WebCodecs `VideoEncoder`（VP9 / VP8）+ `webm-muxer`。
 *
 * 帧来自帧渲染器的 PNG Blob，逐帧喂给编码器（带显式时间戳，离线编码，不按真实时间录制），
 * 编码块由 muxer 缓冲，结束时一次写出。透明背景走 VP9 的 alpha 轨（`alpha: "keep"`），
 * 不支持时由调用方报错（不再回退外部编码器）。
 *
 * `webm-muxer` 上游已标记 deprecated（推荐 Mediabunny），但体积小、API 稳定且支持 alpha；
 * 之后若要换 Mediabunny，只需替换本文件。
 */
import { ArrayBufferTarget, Muxer } from "webm-muxer"

export interface WebmEncodeOptions {
  width: number
  height: number
  fps: number
  /** 0–63，越小画质越好；WebCodecs 只收码率，这里按 CRF 估算。 */
  crf: number
  transparent: boolean
}

/** VP9 优先，VP8 兜底。 */
const CODECS = ["vp09.00.10.08", "vp8"] as const

/**
 * CRF → 码率的估算：每像素比特 `0.5 * 0.94^crf`。
 *
 * CRF 30 ≈ 0.08 bpp（720×1008@24 ≈ 1.4 Mbps），CRF 0 ≈ 0.5 bpp，CRF 63 ≈ 0.01 bpp。
 * WebCodecs 没有 CRF 参数，只能给码率；这是与 ffmpeg 观感最接近的映射。
 */
export function webmBitrate(width: number, height: number, fps: number, crf: number): number {
  const clamped = Math.max(0, Math.min(63, crf))
  const bitsPerPixel = 0.5 * Math.pow(0.94, clamped)
  return Math.max(50_000, Math.round(width * height * fps * bitsPerPixel))
}

/** 选出当前环境支持的编码配置；透明请求要求 alpha 也被支持。 */
export async function pickWebmConfig(
  opts: WebmEncodeOptions,
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === "undefined") return null
  for (const codec of CODECS) {
    const config: VideoEncoderConfig = {
      codec,
      width: opts.width,
      height: opts.height,
      bitrate: webmBitrate(opts.width, opts.height, opts.fps, opts.crf),
      framerate: opts.fps,
      latencyMode: "quality",
      ...(opts.transparent ? { alpha: "keep" } : {}),
    }
    try {
      const result = await VideoEncoder.isConfigSupported(config)
      if (result.supported) return config
    } catch {
      // 该编码器不认这组参数，试下一种。
    }
  }
  return null
}

/** 逐帧喂入、结束时产出 WebM 字节。 */
export class WebmEncoder {
  private readonly muxer: Muxer<ArrayBufferTarget>
  private readonly encoder: VideoEncoder
  private readonly fps: number
  private failure: Error | null = null

  constructor(config: VideoEncoderConfig, opts: WebmEncodeOptions) {
    this.fps = opts.fps
    const isVp9 = config.codec.startsWith("vp09")
    this.muxer = new Muxer({
      target: new ArrayBufferTarget(),
      video: {
        codec: isVp9 ? "V_VP9" : "V_VP8",
        width: opts.width,
        height: opts.height,
        frameRate: opts.fps,
        alpha: opts.transparent,
      },
    })
    this.encoder = new VideoEncoder({
      output: (chunk, meta) => this.muxer.addVideoChunk(chunk, meta),
      error: (error) => {
        this.failure = error instanceof Error ? error : new Error(String(error))
      },
    })
    this.encoder.configure(config)
  }

  /**
   * 加入一帧。
   *
   * @param blob - PNG 帧。
   * @param index - 帧序号（时间戳 = index / fps）。
   */
  async addFrame(blob: Blob, index: number): Promise<void> {
    if (this.failure) throw this.failure
    const bitmap = await createImageBitmap(blob, {
      premultiplyAlpha: "none",
      colorSpaceConversion: "none",
    })
    try {
      const frame = new VideoFrame(bitmap, {
        timestamp: Math.round((index * 1_000_000) / this.fps),
        duration: Math.round(1_000_000 / this.fps),
      })
      try {
        this.encoder.encode(frame, {
          keyFrame: index === 0 || index % Math.max(1, Math.round(this.fps)) === 0,
        })
      } finally {
        frame.close()
      }
    } finally {
      bitmap.close()
    }
    // 背压：排队太多会吃满内存，等编码器消化一部分。
    while (this.encoder.encodeQueueSize > 6) {
      await new Promise((resolve) => setTimeout(resolve, 4))
      if (this.failure) throw this.failure
    }
  }

  /** 冲刷编码器并封装出最终字节。 */
  async finish(): Promise<Uint8Array> {
    await this.encoder.flush()
    this.encoder.close()
    this.muxer.finalize()
    return new Uint8Array(this.muxer.target.buffer)
  }

  /** 中途放弃时关掉编码器，避免泄漏。 */
  close(): void {
    try {
      this.encoder.close()
    } catch {
      // 已关闭 / 未配置：忽略。
    }
  }
}
