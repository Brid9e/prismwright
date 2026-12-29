/**
 * 资源解析器：把系列内相对路径变成 three 纹理。
 *
 * 这是渲染器与运行环境解耦的那个注入点——`@prismwright/renderer` 不知道 Tauri 的
 * 存在，由这里负责「读字节 → object URL → 纹理」。用 object URL 而非直接把
 * ArrayBuffer 交给 `TextureLoader`：后者只接受可被浏览器解码的 URL/图片源，
 * object URL 是让浏览器解码字节的最短路径，且加载完成即可释放，不长期占用内存。
 *
 * 内置图案素材（`builtin:<id>`）不走文件系统：从渲染器注册表取 SVG 文本，做成 SVG blob 的
 * object URL 走同一段解码逻辑。素材随应用分发，卡包里只存虚拟路径。
 */
import { TextureLoader, type Texture } from "three"
import { builtinAssetSvg, isBuiltinAsset, type ResolveAsset } from "@prismwright/renderer/v1"
import { packFs } from "../../tauri/pack-fs"

export interface ResolveAssetOptions {
  /** 系列根目录的绝对路径。 */
  rootDir: string
  /** 某个资源解析失败时的回调（用于在卡片/图层行上打警示徽标）。 */
  onMissing: (rel: string) => void
}

/** 用 object URL 解码一张纹理，解完（无论成败）在 finally 里释放 URL。 */
async function loadFromObjectUrl(blob: Blob): Promise<Texture> {
  const url = URL.createObjectURL(blob)
  try {
    return await new Promise<Texture>((resolve, reject) => {
      new TextureLoader().load(url, resolve, undefined, reject)
    })
  } finally {
    // 纹理已从 object URL 解码完毕，URL 本身即可释放；
    // 放在 finally 保证解码失败时也不泄漏。
    URL.revokeObjectURL(url)
  }
}

/**
 * 构造一个绑定到具体系列根目录的资源解析器。
 *
 * 失败时**既上报也抛出**：上报让 UI 能打徽标，抛出则交给渲染器的纹理缓存兜住
 * （它会把该层回退为占位图并继续渲染其余图层）。静默返回空纹理会让使用者看到
 * 一张没有全息的卡，却不知道是缺文件还是参数调错了。
 *
 * @param opts - 系列根目录与失败回调。
 * @returns 供 `createCardView` 使用的解析器。
 */
export function createResolveAsset({ rootDir, onMissing }: ResolveAssetOptions): ResolveAsset {
  return async (rel) => {
    try {
      if (isBuiltinAsset(rel)) {
        const svg = builtinAssetSvg(rel)
        if (!svg) throw new Error(`[card-renderer] 未知内置素材：${rel}`)
        return await loadFromObjectUrl(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }))
      }
      const bytes = await packFs.readAssetBytes(rootDir, rel)
      return await loadFromObjectUrl(new Blob([bytes]))
    } catch (error) {
      onMissing(rel)
      throw error
    }
  }
}
