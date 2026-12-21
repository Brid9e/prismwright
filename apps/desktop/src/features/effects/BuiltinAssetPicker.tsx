/**
 * 内置图案素材选择器：图片字段旁的图标触发器 + 弹层分组网格（类似图层预设弹层）。
 *
 * 图案与蒙版共用同一套素材列表（边框 / 花纹）。图片字段写 `builtin:<id>`（彩色透明底）；
 * 图像蒙版字段写 `builtin:mask/<id>`（同一图案的白底纯黑版本），弹层缩略图随之显示黑白版。
 */
import { useTranslation } from "react-i18next"
import * as Popover from "@radix-ui/react-popover"
import { LayoutGrid } from "lucide-react"
import { Tooltip } from "../../ui/Tooltip"
import {
  builtinAssetPath,
  builtinMaskAssetPath,
  builtinAssetsByCategory,
  findBuiltinAsset,
  type BuiltinAssetCategory,
} from "@prismwright/renderer/v1"

export interface BuiltinAssetPickerProps {
  kind: "image" | "mask"
  /** 当前字段路径（用于高亮当前素材）。 */
  value: string
  /** 选中素材：图片回传 `builtin:<id>`，蒙版回传 `builtin:mask/<id>`。 */
  onSelect: (path: string) => void
}

/** 图片与蒙版共用同一套分类列表。 */
const CATEGORIES: readonly BuiltinAssetCategory[] = ["frame", "pattern"]

/** SVG → data URL（弹层缩略图直接内联渲染，无需走纹理缓存）。按素材缓存一次。 */
const dataUrlCache = new Map<string, string>()
function assetDataUrl(svg: string): string {
  const cached = dataUrlCache.get(svg)
  if (cached) return cached
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  dataUrlCache.set(svg, url)
  return url
}

/** 当前路径若是内置素材，返回其显示名（i18n 由调用方翻译）；否则 null。 */
export function builtinAssetLabelKey(path: string): string | null {
  return findBuiltinAsset(path)?.labelKey ?? null
}

export function BuiltinAssetPicker({ kind, value, onSelect }: BuiltinAssetPickerProps) {
  const { t } = useTranslation("effect")
  const active = findBuiltinAsset(value)

  return (
    <Popover.Root>
      <Tooltip label={t("builtinAssets.open")}>
        <Popover.Trigger asChild>
          <button
            type="button"
            aria-label={t("builtinAssets.open")}
            aria-haspopup="dialog"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-control text-muted outline-none hover:bg-elevated hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <LayoutGrid size={14} />
          </button>
        </Popover.Trigger>
      </Tooltip>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          collisionPadding={8}
          className="z-50 w-80 rounded-card border border-line-soft bg-elevated p-2 outline-none popover-shadow"
        >
          <div className="flex max-h-96 flex-col gap-2 overflow-y-auto pr-1">
            {CATEGORIES.map((category) => (
              <div key={category} className="flex flex-col gap-1">
                <div className="select-none px-0.5 text-num font-medium uppercase tracking-wide text-disabled">
                  {t(`builtinAssets.category.${category}`)}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {builtinAssetsByCategory(category).map((asset) => {
                    const isActive = active?.id === asset.id
                    const thumb = kind === "mask" ? asset.maskSvg : asset.svg
                    const path =
                      kind === "mask" ? builtinMaskAssetPath(asset.id) : builtinAssetPath(asset.id)
                    return (
                      <Popover.Close asChild key={asset.id}>
                        <button
                          type="button"
                          aria-pressed={isActive}
                          title={t(asset.labelKey)}
                          onClick={() => onSelect(path)}
                          className={`flex min-w-0 flex-col items-center gap-1 rounded-control border p-1 outline-none focus-visible:ring-2 focus-visible:ring-accent/50 ${
                            isActive
                              ? "border-accent bg-panel text-foreground"
                              : "border-line-soft text-muted hover:bg-panel hover:text-foreground"
                          }`}
                        >
                          <span
                            className={`block aspect-[5/7] w-full overflow-hidden rounded-chip border border-line-soft ${
                              kind === "mask" ? "bg-white" : "bg-sunken"
                            }`}
                          >
                            <img
                              src={assetDataUrl(thumb)}
                              alt=""
                              draggable={false}
                              className="h-full w-full object-cover"
                            />
                          </span>
                          <span className="block w-full truncate text-center text-num">
                            {t(asset.labelKey)}
                          </span>
                        </button>
                      </Popover.Close>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
