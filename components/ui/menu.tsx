"use client"

// Menu — alias ของ DropdownMenu ใน @pongpakbn/ui (Radix: arrow keys, typeahead, Esc คืนโฟกัส)
// trigger ที่เป็นปุ่มของเราเองใช้ <MenuTrigger asChild><Button …/></MenuTrigger> (แทน prop render ของ Base UI เดิม)
// รายการลบใช้ <MenuItem destructive>
export {
  DropdownMenu as Menu,
  DropdownMenuTrigger as MenuTrigger,
  DropdownMenuContent as MenuContent,
  DropdownMenuItem as MenuItem,
  DropdownMenuRadioGroup as MenuRadioGroup,
  DropdownMenuRadioItem as MenuRadioItem,
  DropdownMenuLabel as MenuGroupLabel,
} from "@pongpakbn/ui"
