/**
 * 系统级屏幕取色：原生截屏 → 全屏覆盖层 → 点击取像素。
 *
 * WebView2 里的 Web `EyeDropper` 不可用（点击后毫无反应），因此改由 Rust 侧用 GDI
 * `BitBlt` 截取整个虚拟桌面并返回 PNG：这里把截图画进离屏 canvas 用于精确取像素，
 * 同时铺一张同图的覆盖层供用户点选。
 *
 * 顺序是硬约束：**先截屏 → 再进全屏 / 显示覆盖层**。覆盖层在截屏前渲染的话，
 * 截到的就是自己那块黑色遮罩（窗口里套一层黑屏）；全屏也一样，应用铺满屏幕时
 * 黑色遮罩会把整张图吃光。
 *
 * 全屏前什么都不渲染（`capturing` 返回 `null`），窗口从全屏失败时退回窗口内覆盖，
 * 依旧按缩放比从原始截图像素取色。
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

  useEffect(() => {
    let cancelled = false
    const win = getCurrentWindow()
    /** 进入前窗口是否已全屏；`null` = 没有改动过窗口状态。 */
    let originalFullscreen: boolean | null = null

    async function restoreWindow() {
      if (originalFullscreen === null) return
      const value = originalFullscreen
      originalFullscreen = null
      try {
        await win.setFullscreen(value)
      } catch {
        // 窗口已关闭或权限不足：没有可恢复的状态。
      }
    }

    async function run() {
      // 关键顺序：截屏必须发生在覆盖层和全屏之前。
      // 覆盖层一旦先渲染出来，截到的就是它自己（整块黑色），表现为「窗口里套了一层黑屏」。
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

      // 截图拿到后再进全屏，让点选尽量贴近原始屏幕；失败就留在窗口内取色。
      // 全屏完成前不更新可见状态，避免先在窗口里闪一下缩小的截图。
      try {
        originalFullscreen = await win.isFullscreen()
        await win.setFullscreen(true)
      } catch {
        originalFullscreen = null
      }
      if (cancelled) {
        // 全屏期间用户已经取消：把窗口状态还回去。
        void restoreWindow()
        return
      }

      setSize({ width: image.naturalWidth, height: image.naturalHeight })
      setUrl(dataUrl)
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

  // 截屏完成前不渲染任何东西：任何黑底/遮罩都会被截进画面里。
  if (status === "capturing") return null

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
      {status === "error" && (
        <div className="pointer-events-none absolute inset-x-0 top-6 flex flex-col items-center gap-1 text-center">
          <span className="rounded-control bg-black/70 px-2 py-1 text-body text-white/90">
            {t("colorPicker.screenError")}
          </span>
          {error && (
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
