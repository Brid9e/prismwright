/**
 * 模板选择 / 管理对话框。
 *
 * 两种模式共用一个弹窗：
 * - `new`：从模板新建卡（点选即建，走 `applyTemplateAsNewCard`）；
 * - `apply`：套用到已有卡（点选后确认替换，走 `applyTemplateToCard`）。
 *
 * 同一时刻只画一个 `DialogShell`：重命名 / 删除 / 套用确认都是「替换当前内容」的模态，
 * 避免 Radix 嵌套弹窗的焦点冲突；取消后回到列表。操作期间按钮禁用，防止重复触发。
 */
import { useCallback, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { Pencil, Trash2 } from "lucide-react"
import { useUiStore } from "../../store/uiStore"
import { Button } from "../../ui/Button"
import { ConfirmDialog } from "../../ui/ConfirmDialog"
import { DialogShell } from "../../ui/Dialog"
import { toast } from "../../ui/Toast"
import { Tooltip } from "../../ui/Tooltip"
import { TEMPLATE_NAME_MAX, type CardTemplate } from "./template"
import {
  applyTemplateAsNewCard,
  applyTemplateToCard,
  deleteTemplate,
  listTemplates,
  renameTemplate,
} from "./templates"
import { useTemplateThumb } from "./useTemplateThumb"

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

/** 一行模板：缩略图 + 名称 + 操作；点主体即选择。 */
function TemplateRow({
  template,
  disabled,
  onSelect,
  onRename,
  onDelete,
}: {
  template: CardTemplate
  disabled: boolean
  onSelect: () => void
  onRename: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation("templates")
  const thumb = useTemplateThumb(template.meta.id)
  const date = template.meta.createdAt.slice(0, 10)

  return (
    <div className="flex items-center gap-1 rounded-control border border-line-soft p-1 hover:bg-elevated">
      <button
        type="button"
        disabled={disabled}
        onClick={onSelect}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-chip px-1 py-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-40"
      >
        <span className="flex h-12 w-9 shrink-0 items-center justify-center overflow-hidden rounded-chip border border-line-soft bg-sunken">
          {thumb ? (
            <img src={thumb} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="text-num text-disabled">{template.face.layers.length}</span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body text-foreground">{template.meta.name}</span>
          <span className="block text-num text-disabled">
            {t("picker.meta", { count: template.face.layers.length, date })}
          </span>
        </span>
      </button>
      <Tooltip label={t("picker.rename")}>
        <button
          type="button"
          aria-label={t("picker.rename")}
          disabled={disabled}
          onClick={onRename}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-chip text-muted hover:bg-panel hover:text-foreground disabled:opacity-40"
        >
          <Pencil size={12} />
        </button>
      </Tooltip>
      <Tooltip label={t("picker.delete")}>
        <button
          type="button"
          aria-label={t("picker.delete")}
          disabled={disabled}
          onClick={onDelete}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-chip text-muted hover:bg-panel hover:text-danger disabled:opacity-40"
        >
          <Trash2 size={12} />
        </button>
      </Tooltip>
    </div>
  )
}

export function TemplatePickerDialog() {
  const { t } = useTranslation("templates")
  const request = useUiStore((s) => s.templateDialog)
  const close = useUiStore((s) => s.closeTemplateDialog)
  const picker = request?.kind === "picker" ? request : null

  const [templates, setTemplates] = useState<CardTemplate[]>([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [pendingApply, setPendingApply] = useState<CardTemplate | null>(null)
  const [pendingDelete, setPendingDelete] = useState<CardTemplate | null>(null)
  const [renameTarget, setRenameTarget] = useState<CardTemplate | null>(null)
  const [renameValue, setRenameValue] = useState("")

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      setTemplates(await listTemplates())
    } finally {
      setLoading(false)
    }
  }, [])

  // 每次打开都重读列表；关闭时清掉子状态，下一次打开从干净状态开始。
  useEffect(() => {
    if (!picker) {
      setPendingApply(null)
      setPendingDelete(null)
      setRenameTarget(null)
      setBusy(false)
      setError("")
      return
    }
    void refresh()
  }, [picker, refresh])

  async function select(template: CardTemplate) {
    if (!picker || busy) return
    if (picker.mode === "apply") {
      setError("")
      setPendingApply(template)
      return
    }
    setBusy(true)
    setError("")
    try {
      await applyTemplateAsNewCard(template, picker.hidden)
      toast(t("toast.created"), "success")
      close()
    } catch (e) {
      setError(t("toast.failed", { message: errorMessage(e) }))
    } finally {
      setBusy(false)
    }
  }

  async function confirmApply() {
    if (!picker || picker.mode !== "apply" || !pendingApply || busy) return
    setBusy(true)
    try {
      await applyTemplateToCard(pendingApply, picker.cardId)
      toast(t("toast.applied"), "success")
      setPendingApply(null)
      close()
    } catch (e) {
      setPendingApply(null)
      setError(t("toast.failed", { message: errorMessage(e) }))
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete || busy) return
    setBusy(true)
    try {
      await deleteTemplate(pendingDelete.meta.id)
      setPendingDelete(null)
      await refresh()
    } catch (e) {
      setPendingDelete(null)
      setError(t("toast.failed", { message: errorMessage(e) }))
    } finally {
      setBusy(false)
    }
  }

  async function confirmRename() {
    if (!renameTarget || busy) return
    const name = renameValue.trim()
    if (!name) return
    setBusy(true)
    try {
      await renameTemplate(renameTarget.meta.id, name)
      setRenameTarget(null)
      await refresh()
    } catch (e) {
      setRenameTarget(null)
      setError(t("toast.failed", { message: errorMessage(e) }))
    } finally {
      setBusy(false)
    }
  }

  if (renameTarget) {
    return (
      <DialogShell
        open
        title={t("picker.renameTitle")}
        onClose={() => setRenameTarget(null)}
        className="w-80 p-3"
      >
        <div className="flex flex-col gap-2">
          <input
            autoFocus
            type="text"
            value={renameValue}
            maxLength={TEMPLATE_NAME_MAX}
            aria-label={t("picker.nameLabel")}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void confirmRename()
            }}
            className="h-control w-full rounded-control border border-line-soft bg-sunken px-2 text-body text-foreground outline-none hover:border-line focus:border-accent"
          />
          {error && <p className="break-all text-label text-danger">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" disabled={busy} onClick={() => setRenameTarget(null)}>
              {t("picker.cancel")}
            </Button>
            <Button
              variant="primary"
              disabled={busy || renameValue.trim() === ""}
              onClick={() => void confirmRename()}
            >
              {t("picker.confirm")}
            </Button>
          </div>
        </div>
      </DialogShell>
    )
  }

  if (pendingDelete) {
    return (
      <ConfirmDialog
        open
        destructive
        title={t("picker.deleteTitle")}
        body={t("picker.deleteBody", { name: pendingDelete.meta.name })}
        confirmLabel={t("picker.delete")}
        cancelLabel={t("picker.cancel")}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    )
  }

  if (pendingApply) {
    return (
      <ConfirmDialog
        open
        title={t("apply.title")}
        body={t("apply.body", { name: pendingApply.meta.name })}
        confirmLabel={t("apply.confirm")}
        cancelLabel={t("picker.cancel")}
        onCancel={() => setPendingApply(null)}
        onConfirm={() => void confirmApply()}
      />
    )
  }

  const open = picker !== null
  const mode = picker?.mode ?? "new"

  return (
    <DialogShell
      open={open}
      title={mode === "new" ? t("picker.titleNew") : t("picker.titleApply")}
      description={mode === "new" ? t("picker.hintNew") : t("picker.hintApply")}
      onClose={() => {
        if (!busy) close()
      }}
      className="w-96 p-3"
    >
      {error && <p className="mb-2 break-all text-label text-danger">{error}</p>}
      <div className="flex max-h-96 flex-col gap-1.5 overflow-y-auto">
        {loading ? (
          <p className="py-6 text-center text-body text-disabled">{t("picker.loading")}</p>
        ) : templates.length === 0 ? (
          <p className="py-6 text-center text-body leading-relaxed text-disabled">
            {t("picker.empty")}
          </p>
        ) : (
          templates.map((template) => (
            <TemplateRow
              key={template.meta.id}
              template={template}
              disabled={busy}
              onSelect={() => void select(template)}
              onRename={() => {
                setError("")
                setRenameValue(template.meta.name)
                setRenameTarget(template)
              }}
              onDelete={() => {
                setError("")
                setPendingDelete(template)
              }}
            />
          ))
        )}
      </div>
    </DialogShell>
  )
}
