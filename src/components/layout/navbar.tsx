import Link from "next/link"
import { MessageCircleMore } from "lucide-react"

import { MobileNav } from "@/components/layout/mobile-nav"
import { PageContainer } from "@/components/layout/page-container"
import { ThemeSwitcher } from "@/components/layout/theme-switcher"
import { Button } from "@/components/ui/button"

export function BrandLink() {
  return (
    <Link href="/" aria-label="Anonymous Talk home" className="inline-flex shrink-0 items-center gap-2 rounded-md text-lg font-semibold tracking-tight">
      <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
        <MessageCircleMore className="size-5" aria-hidden="true" />
      </span>
      Anonymous Talk
    </Link>
  )
}

export function Navbar() {
  return (
    <header className="border-b border-border bg-background">
      <a href="#main" className="sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:not-sr-only focus:rounded-md focus:bg-background focus:p-3">
        Skip to content
      </a>
      <PageContainer width="wide" className="flex min-h-16 items-center justify-between gap-3">
        <BrandLink />
        <nav aria-label="Main" className="hidden items-center gap-7 text-sm text-muted-foreground lg:flex">
          <Link href="/#features" className="rounded-sm hover:text-foreground motion-safe:transition-colors">Features</Link>
          <Link href="/#how-it-works" className="rounded-sm hover:text-foreground motion-safe:transition-colors">How it works</Link>
        </nav>
        <div className="hidden items-center gap-2 lg:flex">
          <ThemeSwitcher />
          <Button asChild variant="ghost"><Link href="/sign-in" prefetch={false}>Sign in</Link></Button>
          <Button asChild className="px-4"><Link href="/sign-up" prefetch={false}>Get started</Link></Button>
        </div>
        <div className="flex items-center gap-2 lg:hidden">
          <Button asChild size="sm" className="hidden min-[390px]:inline-flex">
            <Link href="/sign-up" prefetch={false}>Get started</Link>
          </Button>
          <MobileNav />
        </div>
      </PageContainer>
    </header>
  )
}
