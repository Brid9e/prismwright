/**
 * 卡片名称 / 备注编辑框。
 *
 * 身份字段不再占设计页的常驻行：标题右侧一个编辑按钮打开本框，名称和备注一起提交。
 * 同一张卡的名称 / 备注合并成一次 `updateCard`，只产生一个撤销点。
 */
import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import type { Card, Rarity } from "@prismwright/schema"
import { usePackStore } from "../../store/packStore"
import { Button } from "../../ui/Button"
import { DialogShell } from "../../ui/Dialog"
import { Select } from "../../ui/Select"
import { RARITIES } from "./rarities"

/** 备注字数上限：身份弹框里说明这张卡是什么、给谁看，两百字足够。 */
const NOTES_MAX = 200

export interface CardIdentityDialogProps {
  card: Card
  open: boolean
  onClose: () => void
}

export function CardIdentityDialog({ card, open, onClose }: CardIdentityDialogProps) {
  const { t } = useTranslation("card")
  const { t: tc } = useTranslation("common")
  const updateCard = usePackStore((s) => s.updateCard)
  const [name, setName] = useState(card.name)
  const [notes, setNotes] = useState(card.notes)
  const [rarity, setRarity] = useState<Rarity>(card.rarity)

  // 打开时从卡片拉一次草稿；关闭后外部撤销 / 换卡也不会把草稿带回来。
  useEffect(() => {
    if (!open) return
    setName(card.name)
    // 旧数据可能超限：进入编辑时先截到上限，避免计数器显示越界。
    setNotes(card.notes.slice(0, NOTES_MAX))
    setRarity(card.rarity)
  }, [open, card.id, card.name, card.notes, card.rarity])

  function save() {
    if (name !== card.name || notes !== card.notes || rarity !== card.rarity) {
      updateCard(card.id, { name, notes: notes.slice(0, NOTES_MAX), rarity })
    }
    onClose()
  }

  return (
    <DialogShell
      open={open}
      title={t("identity.title")}
      onClose={onClose}
      className="w-96 p-3"
    >
      <div className="flex flex-col gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-label text-muted">{t("field.name")}</span>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur()
            }}
            className="h-control w-full rounded-control border border-line-soft bg-sunken px-2 text-body text-foreground outline-none focus:border-accent"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-label text-muted">{t("field.notes")}</span>
          <div className="relative">
            <textarea
              value={notes}
              maxLength={NOTES_MAX}
              onChange={(e) => setNotes(e.target.value.slice(0, NOTES_MAX))}
              rows={4}
              className="min-h-20 w-full resize-y rounded-control border border-line-soft bg-sunken px-2 pb-5 pt-1 text-body text-foreground outline-none focus:border-accent"
            />
            {/* 计数贴在输入框右下角：pb-5 在文本区底部留出一行，避免文字压到计数上。 */}
            <span className="pointer-events-none absolute bottom-1 right-2 text-num tabular-nums text-disabled">
              {notes.length}/{NOTES_MAX}
            </span>
          </div>
        </label>
        <div className="flex flex-col gap-1">
          <span className="text-label text-muted">{t("field.rarity")}</span>
          <Select
            value={rarity}
            onChange={(value) => setRarity(value as Rarity)}
            options={RARITIES.map((value) => ({ value, label: t(`rarity.${value}`) }))}
          />
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onClose}>
            {tc("action.cancel")}
          </Button>
          <Button variant="primary" onClick={save}>{tc("action.confirm")}</Button>
        </div>
      </div>
    </DialogShell>
  )
}
