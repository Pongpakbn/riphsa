"use client"

// Dialog — wrapper บาง ๆ บน Modal ของ @pongpakbn/ui (Radix Dialog: focus trap, Esc, scroll lock, สี/รัศมี/เงา จาก dialog.* tokens)
// คง API เดิมของ riphsa (Dialog/DialogContent/Header/Footer/Title/Description + showCloseButton)
import type { ComponentProps } from "react"
import {
  Modal,
  ModalContent,
  ModalHeader as WdsDialogHeader,
  ModalFooter as WdsDialogFooter,
  ModalTitle as WdsDialogTitle,
  ModalDescription as WdsDialogDescription,
} from "@pongpakbn/ui"

const Dialog = Modal

function DialogContent({
  showCloseButton = true,
  ...props
}: ComponentProps<typeof ModalContent> & { showCloseButton?: boolean }) {
  return <ModalContent hideCloseButton={!showCloseButton} {...props} />
}

const DialogHeader = WdsDialogHeader
const DialogFooter = WdsDialogFooter
const DialogTitle = WdsDialogTitle
const DialogDescription = WdsDialogDescription

export { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle }
