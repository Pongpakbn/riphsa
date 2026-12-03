// หัวข้อหน้าแบบเดียวกับ PageHeader ของ vaultessed: ชื่อหน้า (h1) + คำอธิบาย ซ้าย / ปุ่มของหน้าขวา (จอแคบตกลงใต้ชื่อ)
// และแถบสลับส่วนย่อย (tabs) ใต้แถวชื่อ — desktop ไม่มีแถบบนแล้ว หัวข้อหน้าจึงอยู่ในเนื้อหาเอง

import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export default function PageHeader({ title, description, action, tabs, className }: {
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  tabs?: ReactNode
  className?: string
}) {
  return (
    <div className={cn("mb-6", className)}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-heading-md sm:text-heading-lg">{title}</h1>
          {description && <p className="mt-1 text-body-sm text-text-secondary">{description}</p>}
        </div>
        {action && <div className="max-w-full shrink-0">{action}</div>}
      </div>
      {tabs && <div className="mt-4">{tabs}</div>}
    </div>
  )
}
