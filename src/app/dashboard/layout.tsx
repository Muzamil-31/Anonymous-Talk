import Link from "next/link"
import { redirect } from "next/navigation"
import type { ReactNode } from "react"

import { BrandLink } from "@/components/layout/navbar"
import { PageContainer } from "@/components/layout/page-container"
import { ThemeSwitcher } from "@/components/layout/theme-switcher"
import { Button } from "@/components/ui/button"
import { getAuthSession } from "@/lib/auth"

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const session = await getAuthSession()
  if (!session?.user?.id || !(Date.parse(session.expires) > Date.now())) {
    redirect("/sign-in")
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-background">
        <PageContainer width="wide" className="flex min-h-16 items-center justify-between gap-4">
          <BrandLink />
          <nav aria-label="Dashboard" className="flex items-center gap-2">
            <Button asChild size="sm" variant="secondary">
              <Link href="/dashboard" aria-current="page">Overview</Link>
            </Button>
            <ThemeSwitcher />
          </nav>
        </PageContainer>
      </header>
      <main id="main" tabIndex={-1}>
        <PageContainer width="wide" className="py-8 sm:py-10">
          {children}
        </PageContainer>
      </main>
    </div>
  )
}
