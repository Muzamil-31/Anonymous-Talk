import { Inbox, Link2, Share2 } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"

const messages = [
  {
    time: "2 min ago",
    unread: true,
    pattern: "bg-[repeating-linear-gradient(135deg,currentColor_0_2px,transparent_2px_5px)]",
    body: "You make it easy to ask questions, even when I’m the only one who’s lost.",
  },
  {
    time: "18 min ago",
    unread: true,
    pattern: "bg-[radial-gradient(currentColor_1.4px,transparent_1.5px)] bg-size-[5px_5px]",
    body: "Could you share more of the early sketches? I love seeing how your ideas change.",
  },
  {
    time: "1 hr ago",
    unread: false,
    pattern: "bg-[repeating-radial-gradient(circle,currentColor_0_1.5px,transparent_1.5px_4px)]",
    body: "That little note you left before my talk made my day.",
  },
]

export function ProductPreview() {
  return (
    <div className="relative isolate mx-auto w-full max-w-lg motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 motion-safe:duration-700">
      <div
        aria-hidden="true"
        className="absolute -inset-24 -z-10 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-size-[32px_32px] mask-radial-[ellipse_at_center] mask-radial-from-50% mask-radial-to-75%"
      />
      <Card className="gap-0 overflow-hidden rounded-2xl bg-background py-0 shadow-[0_16px_48px_-18px_var(--border)]">
        <CardHeader className="flex flex-wrap items-center justify-between gap-3 px-4 py-5 sm:px-6">
          <div className="flex items-center gap-2">
            <Inbox aria-hidden="true" className="size-5" />
            <CardTitle className="text-lg">Inbox</CardTitle>
            <Badge variant="secondary" className="font-mono">{messages.length}</Badge>
          </div>
          <Badge variant="outline" className="font-mono text-[11px] font-normal text-muted-foreground">Demo data</Badge>
        </CardHeader>
        <CardContent className="px-0">
          <div className="flex items-center justify-between border-y border-border bg-muted/60 px-4 py-2 font-mono text-xs text-muted-foreground sm:px-6">
            <span>Recent messages</span>
            <span>{messages.filter(message => message.unread).length} unread</span>
          </div>
          <ul className="divide-y divide-border">
            {messages.map(({ time, unread, pattern, body }) => (
              <li key={time} className="flex items-start gap-3 px-4 py-4 sm:px-6">
                <span aria-hidden="true" className={`mt-0.5 size-8 shrink-0 rounded-full border border-border text-muted-foreground ${pattern}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-sm font-medium">Anonymous</span>
                    <span className="sr-only">{unread ? "Unread" : "Read"}</span>
                    {unread && <span aria-hidden="true" className="size-1.5 rounded-full bg-foreground" />}
                    <span className="ms-auto font-mono text-[11px] text-muted-foreground">{time}</span>
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
        <CardFooter className="block border-t border-border bg-card p-4 sm:px-6">
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md [&::-webkit-details-marker]:hidden">
              <Link2 aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate font-mono text-xs">talk.example/river</span>
              <Button asChild size="sm" variant="outline">
                <span><Share2 aria-hidden="true" /> Share link</span>
              </Button>
            </summary>
            <p className="pt-3 text-sm leading-6 text-muted-foreground">
              This is a sample address. Once you have an account, share your own link in a chat or add it to your bio.
            </p>
          </details>
        </CardFooter>
      </Card>
    </div>
  )
}
