import Link from "next/link"
import { ArrowRight, MessageCircleMore } from "lucide-react"

import { PageContainer } from "@/components/layout/page-container"
import { Button } from "@/components/ui/button"

export function CtaSection() {
  return (
    <PageContainer width="wide" className="pb-16 sm:pb-24">
      <section
        aria-labelledby="cta-heading"
        className="relative isolate flex flex-col items-center overflow-hidden rounded-2xl bg-primary px-6 py-14 text-center text-primary-foreground sm:py-20"
      >
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,currentColor_1px,transparent_1px),linear-gradient(to_bottom,currentColor_1px,transparent_1px)] bg-size-[32px_32px] opacity-[0.07]" />
        <MessageCircleMore aria-hidden="true" className="mb-5 size-9" strokeWidth={1.6} />
        <h2 id="cta-heading" className="text-3xl font-semibold tracking-[-0.05em] text-balance sm:text-4xl">
          What would people tell you?
        </h2>
        <p className="mt-3 text-sm text-balance opacity-85 sm:text-base">Create your link and invite honest feedback.</p>
        <Button asChild size="lg" className="group mt-7 h-11 bg-primary-foreground px-5 text-primary hover:bg-primary-foreground/90 focus-visible:ring-primary-foreground">
          <Link href="/sign-up" prefetch={false}>
            Get started <ArrowRight aria-hidden="true" className="motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
          </Link>
        </Button>
      </section>
    </PageContainer>
  )
}
