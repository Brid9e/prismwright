/**
 * 模板缩略图：读 `<appData>/templates/<id>/thumb.png`，转成 object URL。
 *
 * 与卡片缩略图（`useCardThumbnail`）同一套路：走 `packFs.readFileBytes` 拿字节再
 * `createObjectURL`，不依赖 asset 协议。没有缩略图时返回 `null`，由调用方回落占位块。
 */
import { useEffect, useState } from "react"
import { join } from "../../app/path"
import { packFs } from "../../tauri/pack-fs"
import { TEMPLATE_THUMB } from "./template"
import { templatesRoot } from "./templates"

/** 某个模板的缩略图 URL；不可用时为 `null`。 */
export function useTemplateThumb(id: string): string | null {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    let objectUrl: string | null = null
    setUrl(null)
    void (async () => {
      const root = await templatesRoot()
      if (!root) return
      try {
        const bytes = await packFs.readFileBytes(join(root, id, TEMPLATE_THUMB))
        if (!alive) return
        objectUrl = URL.createObjectURL(new Blob([bytes]))
        setUrl(objectUrl)
      } catch {
        // 没有缩略图：保持 null，由调用方回落占位。
      }
    })()
    return () => {
      alive = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [id])

  return url
}
