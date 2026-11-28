/**
 * 系统级屏幕取色：原生截屏 → 全屏覆盖层 → 点击取像素。
 *
 * WebView2 里的 Web `EyeDropper` 不可用（点击后毫无反应），因此改由 Rust 侧用 GDI
 * `BitBlt` 截取整个虚拟桌面并返回 PNG：这里把截图画进离屏 canvas 用于精确取像素，
 * 同时铺一张同图的全屏覆盖层供用户点选。
 *
 * 顺序刻意是「先截屏、后全屏」：先拿到用户此刻看到的桌面，再把窗口铺满当前显示器
 * 提高点选精度；反过来截屏只会拍到应用自己。多显示器时整张虚拟桌面会等比缩放显示，
 * 取色仍从原始截图的像素读取，不会因缩放而混色。
 */
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react"
import { createPortal } from "react-dom"
import { useTranslation } from "react-i18next"
import { invoke } from "@tauri-apps/api/core"
import { getCurrentWindow } from "@tauri-apps/api/window"

export interface ScreenColorPickerProps {
  /** 取到颜色时回调，格式为 `#rrggbb`（透明度由调用方保留）。 */
  onPick: (hex: string) => void
  /** 用户按 Esc / 右键取消。 */
  onCancel: () => void
}

type Status = "capturing" | "ready" | "error"

interface ShotSize {
  width: number
  height: number
}

function toHex(channel: number): string {
  return channel.toString(16).padStart(2, "0")
}

/** 等图片真正解码完成再画进 canvas；`decode()` 在旧内核上不一定可用。 */
function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error("screen capture decode failed"))
    image.src = url
  })
}

export function ScreenColorPicker({ onPick, onCancel }: ScreenColorPickerProps) {
  const { t } = useTranslation("common")
  const [status, setStatus] = useState<Status>("capturing")
  const [error, setError] = useState("")
  const [url, setUrl] = useState("")
  const [size, setSize] = useState<ShotSize | null>(null)
  /** 原始分辨率的截图像素；点选时从这里读色，避开覆盖层缩放。 */
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  /** 进入前窗口是否已全屏；`null` 表示没有改动过窗口状态。 */
  const originalFullscreen = useRef<boolean | null>(null)

  useEffect(() => {
    let cancelled = false
    const win = getCurrentWindow()

    async function restoreWindow() {
      const original = originalFullscreen.current
      if (original === null) return
      originalFullscreen.current = null
      try {
        await win.setFullscreen(original)
      } catch {
        // 窗口已关闭或权限不足：没有可恢复的状态。
      }
    }

    async function run() {
      let png: string
      try {
        png = await invoke<string>("capture_screen_png")
      } catch (err) {
        if (cancelled) return
        setError(err instanceof Error ? err.message : String(err))
        setStatus("error")
        return
      }
      if (cancelled) return

      const dataUrl = `data:image/png;base64,${png}`
      let image: HTMLImageElement
      try {
        image = await loadImage(dataUrl)
      } catch {
        if (cancelled) return
        setError(t("colorPicker.screenError"))
        setStatus("error")
        return
      }
      if (cancelled) return

      const canvas = document.createElement("canvas")
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      canvas.getContext("2d", { willReadFrequently: true })?.drawImage(image, 0, 0)
      canvasRef.current = canvas
      setSize({ width: image.naturalWidth, height: image.naturalHeight })
      setUrl(dataUrl)

      // 全屏失败（例如窗口管理限制）不阻断取色：覆盖层仍可在当前窗口内使用。
      try {
        originalFullscreen.current = await win.isFullscreen()
        await win.setFullscreen(true)
      } catch {
        originalFullscreen.current = null
      }
      if (cancelled) return
      setStatus("ready")
    }

    void run()
    return () => {
      cancelled = true
      void restoreWindow()
    }
    // 只跑一次：回调变化由父组件重建组件来体现。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault()
        onCancel()
      }
    }
    window.addEventListener("keydown", onKeyDown, true)
    return () => window.removeEventListener("keydown", onKeyDown, true)
  }, [onCancel])

  /**
   * 把点击位置换算成截图里的源像素。
   * 覆盖层用 `object-contain` 显示截图，四周可能有黑边，先还原绘制矩形再反算。
   */
  function pickAt(event: ReactMouseEvent<HTMLDivElement>) {
    const canvas = canvasRef.current
    if (!canvas || !size) return
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const scale = Math.min(rect.width / size.width, rect.height / size.height)
    const drawnWidth = size.width * scale
    const drawnHeight = size.height * scale
    const left = rect.left + (rect.width - drawnWidth) / 2
    const top = rect.top + (rect.height - drawnHeight) / 2
    const x = Math.floor((event.clientX - left) / scale)
    const y = Math.floor((event.clientY - top) / scale)
    if (x < 0 || y < 0 || x >= size.width || y >= size.height) return

    const context = canvas.getContext("2d", { willReadFrequently: true })
    if (!context) return
    const [r, g, b] = context.getImageData(x, y, 1, 1).data
    onPick(`#${toHex(r)}${toHex(g)}${toHex(b)}`)
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("colorPicker.pickScreen")}
      className="fixed inset-0 z-[999] cursor-crosshair select-none bg-black"
      onPointerDown={(event) => {
        if (event.button === 0) pickAt(event)
      }}
      onContextMenu={(event) => {
        event.preventDefault()
        onCancel()
      }}
    >
      {url && (
        <img
          src={url}
          alt=""
          draggable={false}
          className="pointer-events-none h-full w-full object-contain"
        />
      )}
      {status !== "ready" && (
        <div className="pointer-events-none absolute inset-x-0 top-6 flex flex-col items-center gap-1 text-center">
          <span className="rounded-control bg-black/70 px-2 py-1 text-body text-white/90">
            {status === "error" ? t("colorPicker.screenError") : t("colorPicker.screenLoading")}
          </span>
          {status === "error" && error && (
            <span className="max-w-lg rounded-control bg-black/70 px-2 py-1 font-mono text-num text-white/70">
              {error}
            </span>
          )}
        </div>
      )}
      {status === "ready" && (
        <div className="pointer-events-none absolute inset-x-0 top-6 flex justify-center">
          <span className="rounded-control bg-black/70 px-2 py-1 text-body text-white/90">
            {t("colorPicker.pickScreenHint")}
          </span>
        </div>
      )}
    </div>,
    document.body,
  )
}
