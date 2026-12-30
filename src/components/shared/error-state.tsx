"use client"

import { CircleAlert } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

const messages = {
  load: "We couldn’t load this section. Please try again.",
  inbox: "We couldn’t load your inbox. Please try again.",
  save: "We couldn’t confirm your changes. Please check before trying again.",
}

type ErrorStateProps = {
  reason?: keyof typeof messages
  onRetry?: () => void
  retrying?: boolean
  disabled?: boolean
}

function ErrorState({ reason = "load", onRetry, retrying = false, disabled = false }: ErrorStateProps) {
  return (
    <div data-slot="error-state" className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card px-5 py-10 text-center text-card-foreground">
      <CircleAlert aria-hidden="true" className="size-5 text-destructive" />
      <p role="alert" className="max-w-sm text-sm leading-6">{messages[reason]}</p>
      {onRetry && (
        <Button type="button" variant="outline" size="sm" disabled={disabled || retrying} onClick={() => onRetry()}>
          {retrying && <Spinner decorative />}
          {retrying ? "Retrying…" : "Try again"}
        </Button>
      )}
    </div>
  )
}

export { ErrorState, type ErrorStateProps }
