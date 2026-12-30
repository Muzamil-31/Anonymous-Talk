"use client"

import type { ComponentProps } from "react"
import { Tooltip as Primitive } from "radix-ui"

import { cn } from "@/lib/utils"

const Tooltip = Primitive.Root
const TooltipTrigger = Primitive.Trigger

function TooltipProvider({ delayDuration = 350, ...props }: ComponentProps<typeof Primitive.Provider>) {
  return <Primitive.Provider delayDuration={delayDuration} {...props} />
}

function TooltipContent({
  container,
  className,
  sideOffset = 6,
  collisionPadding = 8,
  ...props
}: ComponentProps<typeof Primitive.Content> & {
  container?: ComponentProps<typeof Primitive.Portal>["container"]
}) {
  return (
    <Primitive.Portal container={container}>
      <Primitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        className={cn(
          "z-50 max-w-[min(18rem,calc(100vw-1rem))] origin-[var(--radix-tooltip-content-transform-origin)] rounded-md bg-primary px-3 py-1.5 text-xs text-balance text-primary-foreground shadow-sm",
          "duration-150 motion-safe:data-[state=delayed-open]:animate-in motion-safe:data-[state=instant-open]:animate-in motion-safe:fade-in-0 motion-safe:data-[state=closed]:animate-out motion-safe:data-[state=closed]:fade-out-0",
          className
        )}
        {...props}
      />
    </Primitive.Portal>
  )
}

export { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent }
