"use client"

// เมนูจัดการข้อมูล: ส่งออก (ดาวน์โหลด JSON) / นำเข้า (อัปโหลด JSON แทนที่คลังทั้งหมด)
// ใช้ Blob + <a download> ฝั่ง browser (เหมือน TTS — ไม่ต้องมี API server)

import { useRef, useState } from "react"
import { Database, Download, Upload } from "lucide-react"
import { Menu, MenuTrigger, MenuContent, MenuItem } from "@/components/ui/menu"
import { Button } from "@/components/ui/button"
import ConfirmDialog from "@/components/ConfirmDialog"
import type { LangData } from "@/lib/types"
import { buildExport, parseImport } from "@/lib/data"

type DataMenuProps = {
  data: Record<string, LangData>
  onImport: (data: Record<string, LangData>) => void
}

export default function DataMenu({ data, onImport }: DataMenuProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  // เก็บข้อมูลที่ parse ผ่านแล้ว รอผู้ใช้ยืนยันก่อนเขียนทับ (TRUNCATE ทั้งคลัง)
  const [pendingImport, setPendingImport] = useState<Record<string, LangData> | null>(null)

  const handleExport = () => {
    const payload = buildExport(data)
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `riphsa-backup-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      // parse + validate รูปแบบก่อน — ถ้าผิดให้แจ้งเตือนเลย (ยังไม่ถามยืนยัน)
      const text = await file.text()
      const parsed = parseImport(text)
      setPendingImport(parsed) // เก็บไว้รอยืนยันใน ConfirmDialog
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "นำเข้าไม่สำเร็จ")
    } finally {
      e.target.value = "" // รีเซ็ตเพื่อให้เลือกไฟล์เดิมซ้ำได้
    }
  }

  // ยืนยันแล้ว → ส่งข้อมูลให้ parent (ซึ่งจะ optimistic + เรียก replaceCorpus ที่ TRUNCATE + insert)
  const confirmImport = () => {
    if (!pendingImport) return
    onImport(pendingImport)
    setPendingImport(null)
  }

  // นับจำนวนประโยค/คำศัพท์ที่จะนำเข้า เพื่อแสดงในไดอะล็อกยืนยัน
  const importCounts = pendingImport
    ? Object.values(pendingImport).reduce(
        (acc, d) => ({ s: acc.s + (d.sentences?.length ?? 0), v: acc.v + (d.vocab?.length ?? 0) }),
        { s: 0, v: 0 },
      )
    : null

  return (
    <>
      <Menu>
        <MenuTrigger
          render={
            <Button
              size="icon"
              variant="ghost"
              className="h-9 w-9 rounded-full"
              aria-label="จัดการข้อมูล"
            />
          }
        >
          <Database className="h-4 w-4 text-muted-foreground" />
        </MenuTrigger>
        <MenuContent>
          <MenuItem onClick={handleExport} className="text-muted-foreground">
            <Download className="h-4 w-4" /> ส่งออก (JSON)
          </MenuItem>
          <MenuItem onClick={() => fileRef.current?.click()} className="text-muted-foreground">
            <Upload className="h-4 w-4" /> นำเข้า
          </MenuItem>
        </MenuContent>
      </Menu>
      {/* input ซ่อนไว้ — เปิดผ่านเมนู */}
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleFile}
      />

      {/* ยืนยันก่อนนำเข้า — เพราะจะแทนที่คลังทั้งหมด (TRUNCATE) */}
      <ConfirmDialog
        open={!!pendingImport}
        onOpenChange={(o) => { if (!o) setPendingImport(null) }}
        title="นำเข้าและแทนที่คลังทั้งหมด?"
        description={
          importCounts
            ? `จะล้างคลังเดิมทั้งหมดแล้วใส่ประโยค ${importCounts.s} รายการ และคำศัพท์ ${importCounts.v} รายการแทน ไม่สามารถยกเลิกได้`
            : "จะล้างคลังเดิมทั้งหมดแล้วใส่ข้อมูลจากไฟล์นี้แทน ไม่สามารถยกเลิกได้"
        }
        confirmLabel="นำเข้า"
        destructive
        onConfirm={confirmImport}
      />
    </>
  )
}
