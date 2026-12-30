import type { ReactNode } from "react"

import { BrandLink } from "@/components/layout/navbar"
import { PageContainer } from "@/components/layout/page-container"
import { ThemeSwitcher } from "@/components/layout/theme-switcher"

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="border-b border-border">
        <PageContainer width="wide" className="flex min-h-16 flex-wrap items-center justify-between gap-2 py-3">
          <BrandLink />
          <ThemeSwitcher />
        </PageContainer>
      </header>
      <main className="relative isolate flex flex-1 items-center justify-center px-4 py-10 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-size-[32px_32px] mask-radial-[ellipse_at_center] mask-radial-from-20% mask-radial-to-75%"
        />
        <div className="w-full min-w-0 max-w-md motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-300">
          {children}
        </div>
      </main>
    </div>
  )
}
