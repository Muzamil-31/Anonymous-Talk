import Link from "next/link"
import { ArrowDown, ArrowRight } from "lucide-react"

import { ProductPreview } from "@/components/landing/product-preview"
import { PageContainer } from "@/components/layout/page-container"
import { Button } from "@/components/ui/button"

export function HeroSection() {
  return (
    <section aria-labelledby="hero-heading" className="overflow-hidden">
      <PageContainer width="wide" className="grid items-center gap-14 py-16 sm:py-20 lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:py-28">
        <div className="relative z-10 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500">
          <div className="mb-6 flex items-center gap-3 font-mono text-xs tracking-widest text-muted-foreground uppercase">
            <span aria-hidden="true" className="flex h-5 items-center gap-0.5 text-foreground">
              {[6, 12, 20, 10, 16, 8, 4].map(height => (
                <span key={height} className="w-0.5 rounded-full bg-current" style={{ height }} />
              ))}
            </span>
            Anonymous feedback
          </div>
          <h1
            id="hero-heading"
            className="text-[clamp(2rem,10.5vw,4.5rem)] leading-[1.06] font-semibold tracking-[-0.065em] lg:text-[clamp(3.5rem,5.9vw,4.5rem)]"
          >
            Real thoughts.{" "}
            <span className="block">Honest feedback.</span>{" "}
            <span className="relative inline-block text-muted-foreground">
              No names.
              <svg aria-hidden="true" viewBox="0 0 320 20" fill="none" className="absolute -bottom-[0.17em] left-0 w-full text-foreground">
                <path d="M3 16C80 3 214 -1 316 9C248 6 166 8 123 14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </h1>
          <p className="mt-8 max-w-md text-base leading-relaxed text-pretty text-muted-foreground sm:text-lg">
            Discover what people truly think. Create your personal feedback link and receive anonymous messages.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg" className="group h-11 px-5">
              <Link href="/sign-up" prefetch={false}>
                Get started
                <ArrowRight aria-hidden="true" className="motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-11 px-5">
              <Link href="/#how-it-works">How it works <ArrowDown aria-hidden="true" /></Link>
            </Button>
          </div>
        </div>
        <ProductPreview />
      </PageContainer>
    </section>
  )
}
