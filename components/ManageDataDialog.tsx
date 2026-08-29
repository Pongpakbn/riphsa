"use client"

// "จัดการข้อมูล" — ส่งออกคลังทั้งหมดเป็น JSON (สำรอง/ย้าย) และนำเข้า JSON (เพิ่ม/อัปเดตแบบ merge)
// reference tool ต้องเติม/สำรองเนื้อหาได้ง่ายในแอป (ก่อนหน้านี้ CLI เท่านั้น)
// Export: exportAllCorpus → Blob → ดาวน์โหลด; Import: parse JSON → importCorpus (merge) → toast

import { useRef, useState } from "react"
import { Database, Download, Upload, Loader2 } from "lucide-react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { exportAllCorpus, importCorpus } from "@/lib/db/actions"
import { toast } from "@/lib/toast"
import type { ExportFile } from "@/lib/data"

type ManageDataDialogProps = {
  open: boolean
  onOpenChange: (o: boolean) => void
  // เรียกหลัง import สำเร็จ — ให้ parent refresh cache ของภาษา non-default (ไม่งั้นต้องสลับภาษาไป-กลับถึงจะเห็นของใหม่)
  onImported?: () => void
}

export default function ManageDataDialog({ open, onOpenChange, onImported }: ManageDataDialogProps) {
  const [busy, setBusy] = useState<'export' | 'import' | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const doExport = async () => {
    setBusy('export')
    try {
      const data = await exportAllCorpus()
      const file: ExportFile = { app: 'riphsa', version: 1, exportedAt: new Date().toISOString(), data }
      const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `riphsa-export-${new Date().toISOString().slice(0, 10)}.json`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast("ส่งออกข้อมูลแล้ว")
    } catch {
      toast("ส่งออกไม่สำเร็จ", { tone: "error" })
    } finally {
      setBusy(null)
    }
  }

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    setBusy('import')
    try {
      const text = await f.text()
      const parsed = JSON.parse(text) as ExportFile
      if (parsed.app !== 'riphsa' || !parsed.data || typeof parsed.data !== 'object') {
        throw new Error('shape')
      }
      const res = await importCorpus(parsed.data)
      toast(`นำเข้าแล้ว: ${res.sentences} ประโยค, ${res.vocab} คำ (${res.langs} ภาษา)`)
      // แถวที่ข้อมูลไม่ถูกต้องจนต้องข้าม — บอกให้รู้ ไม่ใช่หายเงียบๆ
      if (res.skipped > 0) toast(`ข้ามไป ${res.skipped} รายการที่ข้อมูลไม่ถูกต้อง`, { tone: "error" })
      onImported?.()
      onOpenChange(false)
    } catch {
      toast("ไฟล์ไม่ถูกต้อง หรือนำเข้าไม่สำเร็จ", { tone: "error" })
    } finally {
      setBusy(null)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-2xl max-w-[92vw]">
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2 pr-12">
            <Database className="h-5 w-5 text-primary" />
            <DialogTitle className="text-lg font-bold">จัดการข้อมูล</DialogTitle>
          </div>
          <p className="text-sm text-muted-foreground -mt-2">สำรองหรือย้ายคลังคำ/ประโยคเป็นไฟล์ JSON</p>

          <div className="flex flex-col gap-2">
            <Button variant="outline" className="rounded-xl justify-start gap-2" onClick={doExport} disabled={!!busy}>
              {busy === 'export' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              ส่งออก (ดาวน์โหลด JSON)
            </Button>
            <Button variant="outline" className="rounded-xl justify-start gap-2" onClick={() => fileRef.current?.click()} disabled={!!busy}>
              {busy === 'import' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              นำเข้า (เพิ่ม/อัปเดตจาก JSON)
            </Button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={onFile} />
          </div>

          <p className="text-[11px] text-muted-foreground/70 leading-relaxed">
            นำเข้าจะ <b>เพิ่ม/อัปเดต</b> รายการที่ตรงกัน (ไม่ลบของเดิม) ใช้ไฟล์จากการส่งออกของแอปนี้ หรือตามรูปแบบใน <code>scripts/data/riphsa-import-template.json</code>
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}
