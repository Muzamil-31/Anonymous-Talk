import { notFound } from "next/navigation"
import { ArrowUpRight, Inbox, MailOpen, MessageSquare, Plus } from "lucide-react"

import { DesignSystemShowcase, NotificationDemo } from "@/components/layout/design-system-showcase"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"

const metrics = [
  { name: "Received", value: 36, icon: Inbox },
  { name: "Unread", value: 8, icon: MessageSquare },
  { name: "Read", value: 28, icon: MailOpen },
]

const feedback = [
  { state: "Unread", time: "12 min ago", message: "The weekly design notes are a highlight. Could you share more early sketches next time?" },
  { state: "Read", time: "2 hours ago", message: "I tried the keyboard shortcuts today. Moving through my inbox feels much faster." },
]

export default function DesignSystemPage() {
  if (process.env.NODE_ENV !== "development") notFound()

  return (
    <DesignSystemShowcase>
      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Design system</h1>
        <p className="text-muted-foreground">
          Explore the building blocks of Anonymous Talk. All numbers and messages are fictional.
        </p>
      </header>

      <section aria-label="Sample dashboard" className="space-y-4">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold tracking-tight">Inbox overview</h2>
          <Badge variant="outline">Static demo</Badge>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {metrics.map(({ name, value, icon: Icon }) => (
            <Card key={name} className="gap-3">
              <CardHeader className="flex items-center justify-between">
                <CardDescription>{name}</CardDescription>
                <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
              </CardHeader>
              <CardContent className="text-3xl font-semibold tracking-tight tabular-nums">
                {value}
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {feedback.map(({ state, time, message }) => (
            <Card key={state} className="gap-4">
              <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-medium">Sample feedback</h3>
                <Badge variant={state === "Unread" ? "default" : "secondary"}>{state}</Badge>
              </CardHeader>
              <CardContent className="flex-1 text-sm leading-6">{message}</CardContent>
              <CardFooter className="text-xs text-muted-foreground">
                Anonymous <Separator orientation="vertical" className="mx-1" /> {time}
              </CardFooter>
            </Card>
          ))}
        </div>
      </section>

      <Separator decorative={false} />

      <Card>
        <CardHeader>
          <CardTitle>Buttons</CardTitle>
          <CardDescription>Style samples only. These controls don’t perform actions.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            {(["default", "secondary", "outline", "ghost", "destructive", "link"] as const).map(variant => (
              <Button key={variant} type="button" variant={variant} className="capitalize">
                {variant}
              </Button>
            ))}
            <Button disabled>Disabled</Button>
          </div>
          <Separator />
          <div className="flex flex-wrap items-center gap-3">
            {(["xs", "sm", "default", "lg"] as const).map(size => (
              <Button key={size} type="button" size={size} variant="outline">
                {size} <ArrowUpRight aria-hidden="true" />
              </Button>
            ))}
            {(["icon-xs", "icon-sm", "icon", "icon-lg"] as const).map(size => (
              <Button key={size} type="button" size={size} aria-label={`Add sample (${size})`}>
                <Plus aria-hidden="true" />
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Form controls</CardTitle>
            <CardDescription>Try typing or tabbing between fields. Nothing is submitted.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="demo-name">Display name</Label>
              <Input id="demo-name" placeholder="Sample name" autoComplete="off" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="demo-link" disabled>Profile link</Label>
              <Input id="demo-link" disabled defaultValue="example.com/sample" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="demo-handle">Username (invalid example)</Label>
              <Input id="demo-handle" defaultValue="sample user" readOnly aria-invalid="true" aria-describedby="demo-error" />
              <p id="demo-error" className="text-sm text-destructive">Usernames cannot contain spaces.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="demo-message">Feedback</Label>
              <Textarea id="demo-message" rows={4} placeholder="Write a sample message…" />
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-5">
          <Card>
            <CardHeader><CardTitle>Badges</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {(["default", "secondary", "outline", "destructive"] as const).map(variant => (
                <Badge key={variant} variant={variant} className="capitalize">{variant}</Badge>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Loading states</CardTitle></CardHeader>
            <CardContent className="flex items-center gap-4">
              <Skeleton className="size-10 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3 w-1/3" />
                <Skeleton className="h-3 w-5/6" />
              </div>
            </CardContent>
            <CardFooter className="text-sm text-muted-foreground">
              <Spinner decorative /> Loading sample messages…
            </CardFooter>
          </Card>
          <NotificationDemo />
        </div>
      </div>
    </DesignSystemShowcase>
  )
}
