import Link from "next/link"

import { BrandLink } from "@/components/layout/navbar"
import { PageContainer } from "@/components/layout/page-container"

export function Footer() {
  return (
    <footer className="border-t border-border">
      <PageContainer width="wide" className="flex flex-col gap-6 py-8 md:flex-row md:items-center md:justify-between">
        <BrandLink />
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-4 text-sm text-muted-foreground [&_a]:rounded-sm [&_a:hover]:text-foreground motion-safe:[&_a]:transition-colors">
          <Link href="/#features">Features</Link>
          <Link href="/#how-it-works">How it works</Link>
          <Link href="/sign-in" prefetch={false}>Sign in</Link>
          <Link href="/sign-up" prefetch={false}>Get started</Link>
        </nav>
      </PageContainer>
    </footer>
  )
}
