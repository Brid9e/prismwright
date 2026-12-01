/**
 * 滑块 + 数字框的组合控件。
 *
 * 两者绑同一个值：滑块适合粗调、数字框适合精确定值，编辑器里两者都要。
 * 拖动过程中每次变更都会向上抛（由 store 的合并键收敛成一步历史）。
 *
 * 少数参数（如卡面宽高比）改动代价大——要重建渲染视图，不能每帧跟着滑杆重来。
 * 这类参数传 `onCommit`：拖动期间只走 `onChange`（调用方自己暂存草稿），
 * 松手或数字框提交时才走 `onCommit` 落到数据上。
 */
import { useEffect, useRef } from "react"
import * as RadixSlider from "@radix-ui/react-slider"
import { RotateCcw } from "lucide-react"
import { NumberField } from "./NumberField"
import { IconButton } from "./IconButton"

export interface SliderProps {
  value: number
  onChange: (value: number) => void
  /**
   * 定稿回调：滑杆松手 / 键盘微调结束、数字框失焦或回车、点击复位时触发。
   *
   * 提供它时，调用方应把重活放在这里，而 `onChange` 只暂存草稿。
   * 不提供则行为与单一 `onChange` 完全一致。
   */
  onCommit?: (value: number) => void
  min: number
  max: number
  step?: number
  /** 数字框显示的小数位。 */
  precision?: number
  /**
   * 可访问名。滑杆旁边若没有关联的 `<label>`（例如预览的缩放滑杆），必须传这个，
   * 否则读屏只报得出「滑块」而说不出调的是什么。
   */
  ariaLabel?: string
  disabled?: boolean
  /**
   * 默认值。提供时数字框右侧出现复位图标；点击即 `onChange(defaultValue)`。
   *
   * 不提供则完全不渲染图标——导出 / 预览这类「不是数据参数」的滑杆不受影响。
   */
  defaultValue?: number
  /**
   * 复位图标的可访问名 / Tooltip 文案（由调用方按所在命名空间翻译）。
   * 仅在提供 `defaultValue` 时有意义。
   */
  resetLabel?: string
}

export function Slider({
  value,
  onChange,
  onCommit,
  min,
  max,
  step = 0.01,
  precision = 3,
  ariaLabel,
  disabled,
  defaultValue,
  resetLabel,
}: SliderProps) {
  // 拖动时按帧合并：高回报率鼠标一帧能产生多次 pointermove，逐次上抛会让 store / 渲染器
  // 在一帧里重复提交。rAF 把一帧内的多次移动压成一次，松手时再立即补写最终值。
  const frame = useRef<number | null>(null)
  const pending = useRef<number | null>(null)
  const lastSent = useRef<number | null>(null)
  const onChangeRef = useRef(onChange)
  const onCommitRef = useRef(onCommit)
  onChangeRef.current = onChange
  onCommitRef.current = onCommit

  function send(next: number) {
    if (next === lastSent.current) return
    lastSent.current = next
    onChangeRef.current(next)
  }

  function schedule(next: number) {
    pending.current = next
    if (frame.current !== null) return
    frame.current = requestAnimationFrame(() => {
      frame.current = null
      const value = pending.current
      pending.current = null
      if (value !== null) send(value)
    })
  }

  /** 数字框 / 复位 / 松手：立即写最终值并触发定稿回调。 */
  function commit(value: number) {
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current)
      frame.current = null
    }
    pending.current = null
    send(value)
    onCommitRef.current?.(value)
  }

  // 外部值（撤销 / 复位 / 换图层）变化时同步基准，避免「拖回旧值却被去重跳过」。
  useEffect(() => {
    if (value !== lastSent.current) lastSent.current = value
  }, [value])

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current)
    },
    [],
  )

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <RadixSlider.Root
        value={[value]}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        aria-label={ariaLabel}
        onValueChange={([v]) => schedule(v)}
        onValueCommit={([v]) => commit(v)}
        // 禁用态靠整条 Root 降透明度 + 禁止光标体现。Radix 把 Track / Range / Thumb 都渲染成
        // `<span>`，`:disabled` 伪类对它们无效（`disabled:` 变体会失配、形同虚设），故这两样都提到
        // Root 一层统一处理。
        className={`relative flex h-control min-w-0 flex-1 touch-none select-none items-center ${
          disabled ? "cursor-not-allowed opacity-40" : ""
        }`}
      >
        {/* 扁平厚圆角矩形轨道：与数字框同高（24）同圆角（7）；已滑过部分用实心 track-fill，
            与未滑过的中性灰底形成明确区分。overflow-hidden 让填充在左端随轨道圆角收口。 */}
        <RadixSlider.Track className="relative h-control w-full grow overflow-hidden rounded-control bg-track">
          {/* 已滑过区域本身不圆角：左端由轨道 overflow-hidden 收口，右端保持直边贴着拇指。 */}
          <RadixSlider.Range className="absolute h-full bg-track-fill" />
        </RadixSlider.Track>
        {/* 竖向圆角矩形手柄（8×24），与轨道同高、无投影。 */}
        <RadixSlider.Thumb className="block h-control w-2 rounded-chip bg-foreground outline-none focus-visible:ring-2 focus-visible:ring-accent/50" />
      </RadixSlider.Root>
      <NumberField
        value={value}
        onChange={onCommit ? commit : onChange}
        min={min}
        max={max}
        step={step}
        precision={precision}
        disabled={disabled}
      />
      {defaultValue !== undefined && (
        // 等值时置灰（点击无效）。IconButton 的 28px 命中区里有 7px 内边距；用 -ml-2
        // 抵消这段不可见宽度，让「图标→输入框」与「滑轨→输入框」的视觉间距接近。
        <span className="-ml-2 flex shrink-0">
          <IconButton
            icon={RotateCcw}
            label={resetLabel ?? ""}
            disabled={disabled || value === defaultValue}
            onClick={() => commit(defaultValue)}
          />
        </span>
      )}
    </div>
  )
}
