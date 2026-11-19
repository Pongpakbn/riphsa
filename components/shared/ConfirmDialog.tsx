"use client"

// Dialog ยืนยันแบบ controlled — ใช้แทน window.confirm เพื่อให้จัดสไตล์ได้และเข้ากับธีม
// (decorative → alt="" + aria-hidden)
//
// การใช้: parent คุม `open` + `onConfirm` — เปิด → กดยืนยัน → onConfirm() แล้ว parent ปิดเอง

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/shared/I18nProvider"

type ConfirmDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean // true → ปุ่มยืนยันเป็นสีแดง (ใช้ตอนลบ/ทับข้อมูล)
  onConfirm: () => void
}

export default function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  destructive = false,
  onConfirm,
}: ConfirmDialogProps) {
  const { t } = useI18n()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-body-md font-bold">{title}</DialogTitle>
          <DialogDescription className="text-body-sm text-text-secondary">{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {cancelLabel ?? t("common.cancel")}
          </Button>
          <Button
            variant={destructive ? "danger" : "primary"}
            onClick={() => {
              onConfirm()
              onOpenChange(false)
            }}

>
            {confirmLabel ?? t("common.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
