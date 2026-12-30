import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("h-4 w-full rounded-md bg-muted motion-safe:animate-pulse", className)}
      {...props}
      aria-hidden="true"
    />
  )
}

export { Skeleton }
