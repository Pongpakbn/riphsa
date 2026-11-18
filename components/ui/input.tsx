// Input — wrapper บาง ๆ บน @pongpakbn/ui (กล่อง + โฟกัสริง + สถานะ invalid มาจาก design system)
// หมายเหตุ: className ของ @pongpakbn Input ไปที่ "กล่องครอบ" ไม่ใช่ <input>; ref/props อื่นไปที่ <input>
// variant="onDark" เดิมยังรับไว้ (ไม่ทำอะไรแล้ว — พื้น field มาจาก token control.*)
import type { ComponentProps } from "react"
import { Input as WdsInput } from "@pongpakbn/ui"

function Input(props: ComponentProps<typeof WdsInput> & { variant?: "default" | "onDark" }) {
  const { variant, ...rest } = props
  void variant
  return <WdsInput {...rest} />
}

export { Input }
