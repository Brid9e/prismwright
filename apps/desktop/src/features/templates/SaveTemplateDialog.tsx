/**
 * 「存为模板」命名弹框。
 *
 * 默认取当前卡片的名称（空名回落「未命名模板」）；确认后由 `saveTemplateFromCard`
 * 写模板目录 + 拷素材 + 拷缩略图。保存中禁用按钮，失败在框内显示原因。
 */
import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { findCard, usePackStore } from "../../store/packStore"
import { useUiStore } from "../../store/uiStore"
import { Button } from "../../ui/Button"
import { DialogShell } from "../../ui/Dialog"
import { toast } from "../../ui/Toast"
import { TEMPLATE_NAME_MAX } from "./template"
import { saveTemplateFromCard } from "./templates"

export function SaveTemplateDialog() {
  const { t } = useTranslation("templates")
  const request = useUiStore((s) => s.templateDialog)
  const close = useUiStore((s) => s.closeTemplateDialog)
  const pack = usePackStore((s) => s.pack)
  const open = request?.kind === "save"
  const card = open ? findCard(pack, request.cardId) : null

  const [name, setName] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  // 打开时按当前卡名给一份草稿；只跟随卡片身份变化，不因后台状态刷新把输入冲掉。
  useEffect(() => {
    if (!open || !card) return
    setName(card.name.trim() || t("save.defaultName"))
    setError("")
    setBusy(false)
  }, [open, card?.id, card?.name, t])

  async function save() {
    if (busy || !card) return
    const trimmed = name.trim()
    if (trimmed === "") {
      setError(t("save.nameRequired"))
      return
    }
    setBusy(true)
    setError("")
    try {
      await saveTemplateFromCard(card, trimmed)
      toast(t("toast.saved"), "success")
      close()
    } catch (e) {
      setError(t("toast.failed", { message: e instanceof Error ? e.message : String(e) }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <DialogShell
      open={open}
      title={t("save.title")}
      description={t("save.hint")}
      onClose={() => {
        if (!busy) close()
      }}
      className="w-96 p-3"
    >
      <div className="flex flex-col gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-label text-muted">{t("save.nameLabel")}</span>
          <input
            autoFocus
            type="text"
            value={name}
            maxLength={TEMPLATE_NAME_MAX}
            disabled={busy}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void save()
            }}
            className="h-control w-full rounded-control border border-line-soft bg-sunken px-2 text-body text-foreground outline-none placeholder:text-disabled hover:border-line focus:border-accent disabled:opacity-40"
          />
        </label>
        {error && <p className="break-all text-label text-danger">{error}</p>}
        <div className="mt-1 flex justify-end gap-2">
          <Button variant="ghost" disabled={busy} onClick={close}>
            {t("picker.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={busy || name.trim() === ""}
            onClick={() => void save()}
          >
            {t("save.confirm")}
          </Button>
        </div>
      </div>
    </DialogShell>
  )
}
