import { Inbox, Link2, MailCheck, MessageCircleDashed, Sparkles, ToggleRight } from "lucide-react"

import { PageContainer } from "@/components/layout/page-container"
import { SectionHeading } from "@/components/layout/section-heading"

const features = [
  {
    icon: MessageCircleDashed,
    title: "Anonymous messages",
    description: "People can write to you without signing up or attaching a name to their message.",
  },
  {
    icon: Link2,
    title: "Your personal link",
    description: "Add one feedback link to your bio, share it with a group, or send it after a presentation.",
  },
  {
    icon: Inbox,
    title: "A dedicated inbox",
    description: "See what’s unread, revisit useful feedback, and delete messages you don’t want to keep.",
  },
  {
    icon: Sparkles,
    title: "AI-suggested questions",
    description: "When someone isn’t sure what to ask, suggested questions can help them get started.",
  },
  {
    icon: ToggleRight,
    title: "A pause when you need it",
    description: "Stop accepting new feedback at any time. Turn it back on when you’re ready.",
  },
  {
    icon: MailCheck,
    title: "Email verification",
    description: "Confirm your email with a six-digit code when you create your account.",
  },
]

export function FeaturesSection() {
  return (
    <section id="features" aria-labelledby="features-heading" className="scroll-mt-4 border-y border-border bg-surface text-surface-foreground">
      <PageContainer width="wide" className="py-16 sm:py-24">
        <p className="mb-3 font-mono text-xs tracking-widest text-muted-foreground uppercase">Features</p>
        <SectionHeading
          id="features-heading"
          title="Your inbox, on your terms."
          className="[&_h2]:text-3xl [&_h2]:tracking-[-0.045em] sm:[&_h2]:text-4xl"
        />
        <ul className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, description }) => (
            <li key={title} className="group bg-background p-6 hover:bg-card motion-safe:transition-colors lg:p-8">
              <Icon aria-hidden="true" strokeWidth={1.6} className="mb-6 size-6 motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5" />
              <h3 className="font-semibold tracking-tight">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-pretty text-muted-foreground">{description}</p>
            </li>
          ))}
        </ul>
      </PageContainer>
    </section>
  )
}
