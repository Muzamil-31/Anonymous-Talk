import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

type SectionHeadingProps = {
  id?: string
  title: string
  description?: ReactNode
  action?: ReactNode
  level?: 1 | 2 | 3 | 4 | 5 | 6
  className?: string
}

function SectionHeading({ id, title, description, action, level = 2, className }: SectionHeadingProps) {
  const Heading = `h${level}` as const

  return (
    <div data-slot="section-heading" className={cn("flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between", className)}>
      <div className="min-w-0 space-y-1">
        <Heading id={id} className={cn("font-semibold tracking-tight", level === 1 ? "text-3xl sm:text-4xl" : "text-xl")}>
          {title}
        </Heading>
        {description && <div className="text-sm leading-6 text-muted-foreground">{description}</div>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  )
}

export { SectionHeading, type SectionHeadingProps }
