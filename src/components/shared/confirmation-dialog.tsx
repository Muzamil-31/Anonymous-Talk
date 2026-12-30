"use client"

import { useRef, useState, type ReactElement } from "react"

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Spinner } from "@/components/ui/spinner"

type ConfirmationDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void | Promise<void>
  trigger?: ReactElement
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  pendingLabel?: string
  variant?: "default" | "destructive"
  container?: HTMLElement | null
}

function ConfirmationDialog({
  open, onOpenChange, onConfirm, trigger, title, description, container,
  confirmLabel = "Confirm", cancelLabel = "Cancel", pendingLabel = "Working…",
  variant = "default",
}: ConfirmationDialogProps) {
  const inFlight = useRef(false)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  async function confirm() {
    if (inFlight.current) return
    inFlight.current = true
    setPending(true)
    setFailed(false)
    try {
      await onConfirm()
      onOpenChange(false)
    } catch {
      setFailed(true)
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={next => {
        if (inFlight.current) return
        setFailed(false)
        onOpenChange(next)
      }}
    >
      {trigger && <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>}
      <AlertDialogContent container={container} aria-busy={pending}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {failed && (
          <p role="alert" className="text-sm text-destructive">
            We couldn’t complete that action. Please try again or cancel.
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            variant={variant}
            aria-disabled={pending}
            onClick={event => {
              event.preventDefault()
              void confirm()
            }}
          >
            {pending && <Spinner decorative />}
            {pending ? pendingLabel : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export { ConfirmationDialog, type ConfirmationDialogProps }
