import type { ReactNode } from "react"
import { Inbox, type LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

type EmptyStateProps = {
  icon?: LucideIcon
  title: string
  description: string
  action?: ReactNode
  className?: string
}

function EmptyState({ icon: Icon = Inbox, title, description, action, className }: EmptyStateProps) {
  return (
    <div data-slot="empty-state" className={cn("flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card px-5 py-10 text-center text-card-foreground", className)}>
      <span className="rounded-lg border border-border bg-background p-2.5 shadow-xs">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <div className="max-w-sm space-y-1">
        <p className="font-semibold tracking-tight">{title}</p>
        <p className="text-sm leading-6 text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  )
}

export { EmptyState, type EmptyStateProps }
