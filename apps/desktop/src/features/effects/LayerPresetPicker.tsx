/**
 * 图层全息预设选择器：紧凑触发器 + 点击弹出的预设网格（类似 PS 的预设面板）。
 *
 * 预设不直接铺在渐变面板里——触发按钮只显示当前状态（预设名 / 已调整 / 自定义），点开后在
 * 弹层里以 3 列等间距网格选择；选中立即把整组配方应用到当前图层并关闭弹层。
 * 预设行的「完全匹配 / 仅调色板匹配」由父组件（LayerDetail）用渲染器预设表算出后传入。
 */
import { useTranslation } from "react-i18next"
import * as Popover from "@radix-ui/react-popover"
import { ChevronDown } from "lucide-react"
import { LAYER_PRESET_IDS, LAYER_PRESETS, type LayerPresetId } from "@prismwright/renderer/v1"
import { PropertyRow } from "../../ui/PropertyRow"

/** 渐变面板的预设行状态（由父组件按当前层匹配结果算好）。 */
export interface LayerPresetUi {
  /** 当前层完全匹配的预设（高亮）；无则 null。 */
  activeId: LayerPresetId | null
  /** 仅按调色板匹配到的预设（用于「已调整」提示）；无则 null。 */
  paletteId: LayerPresetId | null
  onApply: (id: LayerPresetId) => void
}

/** 预设色条的 CSS 渐变（取配方调色板前 6 个色标）。 */
function presetGradient(id: LayerPresetId): string {
  const colors = LAYER_PRESETS[id].colors
  return `linear-gradient(90deg, ${colors.map((c) => c.color).join(", ")})`
}

export function LayerPresetPicker({ preset }: { preset: LayerPresetUi }) {
  const { t } = useTranslation("effect")
  const shown = preset.activeId ?? preset.paletteId
  const modified = preset.activeId === null && preset.paletteId !== null

  return (
    <PropertyRow label={t("layerPreset.label")} grow>
      <Popover.Root>
        <Popover.Trigger asChild>
          <button
            type="button"
            aria-haspopup="dialog"
            className="flex h-control w-full min-w-0 items-center gap-2 rounded-control border border-line-soft bg-sunken px-2 text-body text-foreground outline-none hover:border-line focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <span
              className="h-3 w-6 shrink-0 rounded-chip border border-line-soft"
              style={{ background: shown ? presetGradient(shown) : "transparent" }}
            />
            <span className="min-w-0 flex-1 truncate text-left">
              {shown ? t(`layerPreset.${shown}`) : t("layerPreset.custom")}
            </span>
            {modified && (
              <span className="shrink-0 text-num text-muted">{t("layerPreset.modified")}</span>
            )}
            <ChevronDown size={12} className="shrink-0 text-muted" />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            sideOffset={6}
            collisionPadding={8}
            className="z-50 w-64 rounded-card border border-line-soft bg-elevated p-2 outline-none popover-shadow"
          >
            <div className="grid grid-cols-3 gap-2">
              {LAYER_PRESET_IDS.map((id) => {
                const active = preset.activeId === id
                return (
                  <Popover.Close asChild key={id}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => preset.onApply(id)}
                      className={`flex flex-col items-center gap-1 rounded-control border p-1 outline-none focus-visible:ring-2 focus-visible:ring-accent/50 ${
                        active
                          ? "border-accent bg-panel text-foreground"
                          : "border-line-soft text-muted hover:bg-panel hover:text-foreground"
                      }`}
                    >
                      <span
                        className="block h-8 w-full rounded-chip border border-line-soft"
                        style={{ background: presetGradient(id) }}
                      />
                      <span className="block w-full truncate text-center text-num">
                        {t(`layerPreset.${id}`)}
                      </span>
                    </button>
                  </Popover.Close>
                )
              })}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </PropertyRow>
  )
}
