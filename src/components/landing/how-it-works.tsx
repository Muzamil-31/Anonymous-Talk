import { PageContainer } from "@/components/layout/page-container"
import { SectionHeading } from "@/components/layout/section-heading"

const steps = [
  { title: "Create an account", description: "Choose a username and verify your email to set up your inbox." },
  { title: "Share your feedback link", description: "Send your personal link to the people you’d like to hear from." },
  { title: "Read and manage messages", description: "Open your inbox to read anonymous feedback and decide what to keep." },
]

export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="steps-heading" className="scroll-mt-4">
      <PageContainer width="wide" className="py-16 sm:py-24">
        <p className="mb-3 font-mono text-xs tracking-widest text-muted-foreground uppercase">How it works</p>
        <SectionHeading
          id="steps-heading"
          title="From sign-up to your first message."
          className="[&_h2]:text-3xl [&_h2]:tracking-[-0.045em] sm:[&_h2]:text-4xl"
        />
        <ol className="mt-10 grid gap-8 md:grid-cols-3">
          {steps.map(({ title, description }, index) => (
            <li key={title} className="grid grid-cols-[auto_1fr] gap-4 md:block">
              <div className="flex items-center gap-4 md:mb-5">
                <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center self-start rounded-full border border-border bg-surface font-mono text-sm">
                  0{index + 1}
                </span>
                {index < steps.length - 1 && <span aria-hidden="true" className="hidden grow border-t border-dashed border-input md:block" />}
              </div>
              <div>
                <h3 className="font-semibold tracking-tight">{title}</h3>
                <p className="mt-2 max-w-xs text-sm leading-6 text-muted-foreground">{description}</p>
              </div>
            </li>
          ))}
        </ol>
      </PageContainer>
    </section>
  )
}
