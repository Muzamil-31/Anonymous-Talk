import { Check, Link2 } from "lucide-react"

import { Spinner } from "@/components/ui/spinner"
import type { useCheckUsername } from "@/hooks/auth/use-check-username"

type Availability = ReturnType<typeof useCheckUsername>

const labels = {
  idle: "",
  checking: "Checking availability…",
  available: "Username available",
  taken: "Username taken. Try another name.",
  limited: "Checks are paused. Try again in a minute.",
  unknown: "Availability unknown. You can still submit.",
}

export function UsernameAvailability({ username, status }: Availability) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 rounded-md border border-border bg-muted/50 px-3 py-2 text-muted-foreground">
        <Link2 aria-hidden="true" className="size-4 shrink-0" />
        <span className="sr-only">Feedback link preview</span>
        <span className="font-mono text-xs break-all">/u/{username || "your_username"}</span>
      </div>
      <p id="username-availability" role="status" aria-atomic="true"
        className={`flex min-h-5 items-center gap-1.5 text-sm ${status === "taken" ? "text-destructive" : "text-muted-foreground"}`}>
        {status === "checking" && <Spinner decorative />}
        {status === "available" && <Check aria-hidden="true" className="size-4" />}
        {labels[status]}
      </p>
    </div>
  )
}
