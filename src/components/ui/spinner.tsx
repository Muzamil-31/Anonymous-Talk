import type { ComponentProps } from "react"
import { LoaderCircle } from "lucide-react"

import { cn } from "@/lib/utils"

function Spinner({
  className,
  label = "Loading",
  decorative = false,
  ...props
}: Omit<ComponentProps<"span">, "children"> & {
  label?: string
  decorative?: boolean
}) {
  return (
    <span
      data-slot="spinner"
      role={decorative ? undefined : "status"}
      aria-hidden={decorative || undefined}
      className={cn("inline-flex size-4 shrink-0 align-middle", className)}
      {...props}
    >
      <LoaderCircle aria-hidden="true" className="size-full motion-safe:animate-spin" />
      {!decorative && <span className="sr-only">{label}</span>}
    </span>
  )
}

export { Spinner }
