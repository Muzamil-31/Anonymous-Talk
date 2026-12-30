import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

const widths = {
  narrow: "max-w-2xl",
  default: "max-w-5xl",
  wide: "max-w-6xl",
  full: "max-w-none",
}

type PageContainerProps = ComponentProps<"div"> & { width?: keyof typeof widths }

function PageContainer({ width = "default", className, ...props }: PageContainerProps) {
  return (
    <div
      data-slot="page-container"
      className={cn("mx-auto w-full min-w-0 px-4 sm:px-6 lg:px-8", widths[width], className)}
      {...props}
    />
  )
}

export { PageContainer, type PageContainerProps }
