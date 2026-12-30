"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { Bookmark, ChevronDown, Ellipsis, Mail, MailOpen, MessageSquare, RotateCcw, Trash2, UserRound } from "lucide-react"

import { OTPInput } from "@/components/auth/otp-input"
import { PasswordInput } from "@/components/auth/password-input"
import { PageContainer } from "@/components/layout/page-container"
import { SectionHeading } from "@/components/layout/section-heading"
import { ThemeSwitcher, type ThemePreference } from "@/components/layout/theme-switcher"
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog"
import { EmptyState } from "@/components/shared/empty-state"
import { ErrorState } from "@/components/shared/error-state"
import { LoadingState } from "@/components/shared/loading-state"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Field } from "@/components/ui/field"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { notify } from "@/components/ui/sonner"
import { Switch } from "@/components/ui/switch"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

// The app defines its light palette on :root only. Reuse those declarations
// inside the preview when the surrounding document has the dark theme.
function readLightPalette() {
  const palette = new Map<string, string>()
  for (const sheet of Array.from(document.styleSheets)) {
    if (sheet.href && new URL(sheet.href).origin !== location.origin) continue
    for (const rule of Array.from(sheet.cssRules)) {
      if (!(rule instanceof CSSStyleRule)) continue
      const selectors = rule.selectorText.split(",").map(selector => selector.trim())
      if (!selectors.includes(":root")) continue
      for (const name of Array.from(rule.style)) {
        if (name.startsWith("--")) palette.set(name, rule.style.getPropertyValue(name))
      }
    }
  }
  return palette
}

export function DesignSystemShowcase({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemePreference>("system")
  const preview = useRef<HTMLDivElement>(null)
  const [portal, setPortal] = useState<HTMLDivElement | null>(null)

  useEffect(() => {
    const element = preview.current
    if (!element) return
    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const palette = readLightPalette()

    function updateTheme() {
      if (!element) return
      const dark = theme === "dark" || (theme === "system" && media.matches)
      element.classList.toggle("dark", dark)
      element.style.colorScheme = dark ? "dark" : "light"
      for (const [name, value] of palette) {
        if (dark) element.style.removeProperty(name)
        else element.style.setProperty(name, value)
      }
    }

    updateTheme()
    if (theme === "system") {
      media.addEventListener("change", updateTheme)
      return () => media.removeEventListener("change", updateTheme)
    }
  }, [theme])

  return (
    <div
      ref={preview}
      className="min-h-dvh bg-background text-foreground motion-safe:transition-colors [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-ring"
    >
      <div className="border-b border-border">
        <PageContainer width="wide" className="flex flex-wrap items-center justify-between gap-4 py-4">
          <div className="flex items-center gap-2 text-sm font-semibold tracking-tight">
            <MessageSquare aria-hidden="true" className="size-5" />
            Anonymous Talk
            <Badge variant="secondary" className="ml-1">Development</Badge>
          </div>
          <ThemeSwitcher container={portal} value={theme} onValueChange={setTheme} />
        </PageContainer>
      </div>
      <main>
        <PageContainer width="wide" className="space-y-8 py-8 sm:py-12">
          {children}
          <FormDemo />
          <OverlayDemo container={portal} />
          <SharedDemo container={portal} />
        </PageContainer>
      </main>
      <div ref={setPortal} data-slot="showcase-portals" />
    </div>
  )
}

function SharedDemo({ container }: { container: HTMLDivElement | null }) {
  const [status, setStatus] = useState<"error" | "retrying" | "ready">("error")
  const [open, setOpen] = useState(false)
  const [removed, setRemoved] = useState(false)
  const [page, setPage] = useState(false)
  const firstAttempt = useRef(true)
  const retryTimer = useRef<number | null>(null)

  useEffect(() => () => {
    if (retryTimer.current !== null) window.clearTimeout(retryTimer.current)
  }, [])

  function retry() {
    if (retryTimer.current !== null) return
    setStatus("retrying")
    retryTimer.current = window.setTimeout(() => {
      retryTimer.current = null
      setStatus("ready")
    }, 900)
  }

  function reset() {
    setStatus("error")
    setPage(false)
    setRemoved(false)
    firstAttempt.current = true
  }

  return (
    <section aria-labelledby="shared-demo-heading" className="space-y-5">
      <SectionHeading
        id="shared-demo-heading"
        title="Inbox states"
        description="Explore fictional inbox states. Reset these examples to repeat the interactions."
        action={
          <Button type="button" variant="outline" size="sm" disabled={status === "retrying" || open} onClick={reset}>
            <RotateCcw aria-hidden="true" /> Reset examples
          </Button>
        }
      />
      <div className="grid gap-5 md:grid-cols-2">
        <EmptyState title="Your inbox is empty" description="New feedback will appear here when someone sends you a message." />
        {status === "ready" ? (
          <div role="status" className="grid min-h-48 place-items-center rounded-xl border border-border bg-card p-5 text-center text-sm">
            Sample inbox loaded. No new feedback.
          </div>
        ) : (
          <ErrorState reason="inbox" retrying={status === "retrying"} onRetry={retry} />
        )}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Switch id="preview-page-loading" checked={page} onCheckedChange={setPage} />
            <Label htmlFor="preview-page-loading">Page loading preview</Label>
          </div>
          <LoadingState variant={page ? "page" : "section"} />
        </div>
        <div className="space-y-4 self-start rounded-xl border border-border bg-card p-6 text-card-foreground">
          <h3 className="font-semibold">Delete confirmation</h3>
          <p className="text-sm leading-6 text-muted-foreground">
            The first attempt simulates a failure. Confirm again to remove the sample.
          </p>
          <p role="status" className="text-sm">
            {removed ? "Sample message removed." : "“I’d love to see more keyboard shortcuts.”"}
          </p>
          <ConfirmationDialog
            container={container}
            open={open}
            onOpenChange={next => { if (!removed || !next) setOpen(next) }}
            trigger={
              <Button type="button" variant="destructive" aria-disabled={removed} className="aria-disabled:opacity-50">
                <Trash2 aria-hidden="true" /> Delete sample
              </Button>
            }
            title="Delete this sample message?"
            description="Only the fictional message in this example will be removed."
            variant="destructive"
            confirmLabel="Delete message"
            pendingLabel="Deleting…"
            onConfirm={async () => {
              await new Promise<void>(resolve => window.setTimeout(resolve, 800))
              if (firstAttempt.current) {
                firstAttempt.current = false
                throw new Error("Simulated failure")
              }
              setRemoved(true)
            }}
          />
        </div>
      </div>
    </section>
  )
}

function OverlayDemo({ container }: { container: HTMLDivElement | null }) {
  const [density, setDensity] = useState("comfortable")
  const [showTime, setShowTime] = useState(true)
  const [saved, setSaved] = useState(false)
  const [read, setRead] = useState(false)
  const [deleted, setDeleted] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const timer = useRef<number | null>(null)
  const menuTrigger = useRef<HTMLButtonElement>(null)
  const restoreButton = useRef<HTMLButtonElement>(null)
  const fromMenu = useRef(false)

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
  }, [])

  function simulateDelete() {
    if (timer.current !== null) return
    setPending(true)
    timer.current = window.setTimeout(() => {
      timer.current = null
      setDeleted(true)
      setPending(false)
      setConfirming(false)
    }, 800)
  }

  return (
    <TooltipProvider delayDuration={300}>
      <Card>
        <CardHeader>
          <CardTitle>Dialogs and menus</CardTitle>
          <CardDescription>Try the controls on this fictional message. Changes last only until you reload.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <Dialog>
              <DialogTrigger asChild>
                <Button type="button" variant="outline">About this inbox</Button>
              </DialogTrigger>
              <DialogContent container={container}>
                <DialogHeader>
                  <DialogTitle>Sample inbox</DialogTitle>
                  <DialogDescription>
                    Use the account menu to change the message spacing or hide the timestamp.
                    Hover over an icon or focus it with Tab to see what it does.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose asChild><Button type="button">Got it</Button></DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline">
                  <UserRound aria-hidden="true" /> Demo account <ChevronDown aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent container={container} align="start" className="w-52">
                <DropdownMenuGroup aria-label="Inbox preferences">
                  <DropdownMenuLabel>Inbox preferences</DropdownMenuLabel>
                  <DropdownMenuCheckboxItem checked={showTime} onCheckedChange={setShowTime}>
                    Show timestamp
                  </DropdownMenuCheckboxItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Message spacing</DropdownMenuLabel>
                <DropdownMenuRadioGroup aria-label="Message spacing" value={density} onValueChange={setDensity}>
                  <DropdownMenuRadioItem value="comfortable">Comfortable</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="compact">Compact</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <AlertDialog open={confirming} onOpenChange={open => {
            if (!pending) setConfirming(open)
          }}>
            {deleted ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-4">
                <p role="status" className="text-sm">Sample message removed.</p>
                <Button
                  type="button"
                  ref={restoreButton}
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setDeleted(false)
                    window.requestAnimationFrame(() => menuTrigger.current?.focus())
                  }}
                >
                  Restore sample
                </Button>
              </div>
            ) : (
              <div className={cn("flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background", density === "compact" ? "p-3" : "p-6")}>
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={read ? "secondary" : "default"}>{read ? "Read" : "Unread"}</Badge>
                    {saved && <Badge variant="outline">Saved</Badge>}
                    {showTime && <span className="text-xs text-muted-foreground">5 minutes ago</span>}
                  </div>
                  <p className="text-sm">Could you share a walkthrough of your next project?</p>
                </div>
                <div className="flex items-center gap-1">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button type="button" variant="ghost" size="icon" aria-label="Save sample message" aria-pressed={saved} onClick={() => setSaved(value => !value)}>
                        <Bookmark aria-hidden="true" className={saved ? "fill-current" : undefined} />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent container={container}>{saved ? "Remove from saved" : "Save for later"}</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <AlertDialogTrigger asChild>
                        <Button type="button" variant="ghost" size="icon" aria-label="Delete sample message">
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </AlertDialogTrigger>
                    </TooltipTrigger>
                    <TooltipContent container={container}>Review before deleting</TooltipContent>
                  </Tooltip>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" ref={menuTrigger} variant="ghost" size="icon" aria-label="Sample message actions">
                        <Ellipsis aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      container={container}
                      align="end"
                      onCloseAutoFocus={event => {
                        if (fromMenu.current) {
                          event.preventDefault()
                          setConfirming(true)
                        }
                      }}
                    >
                      <DropdownMenuLabel>Message actions</DropdownMenuLabel>
                      <DropdownMenuItem onSelect={() => setRead(value => !value)}>
                        {read ? <Mail aria-hidden="true" /> : <MailOpen aria-hidden="true" />}
                        {read ? "Mark as unread" : "Mark as read"}
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled>Reply unavailable</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => { fromMenu.current = true }}>
                        <Trash2 aria-hidden="true" /> Delete message…
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            )}
            <AlertDialogContent
              container={container}
              aria-busy={pending}
              onCloseAutoFocus={event => {
                const target = restoreButton.current ?? (fromMenu.current ? menuTrigger.current : null)
                fromMenu.current = false
                if (target) {
                  event.preventDefault()
                  target.focus()
                }
              }}
            >
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this sample message?</AlertDialogTitle>
                <AlertDialogDescription>
                  This removes the fictional message from this preview only. You can restore it afterward.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  aria-disabled={pending}
                  onClick={event => {
                    event.preventDefault()
                    simulateDelete()
                  }}
                >
                  {pending ? "Removing…" : "Delete message"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      </Card>
    </TooltipProvider>
  )
}

function FormDemo() {
  const [name, setName] = useState("Sample user")
  const [code, setCode] = useState("")
  const [acceptFeedback, setAcceptFeedback] = useState(true)
  const [confirmed, setConfirmed] = useState(false)

  return (
    <section aria-labelledby="demo-forms-title" className="space-y-4">
      <h2 id="demo-forms-title" className="text-xl font-semibold tracking-tight">
        Interactive forms
      </h2>
      <p className="text-sm text-muted-foreground">
        Use fictional values only. These controls don’t send messages or change account settings.
      </p>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Field validation</CardTitle></CardHeader>
          <CardContent className="space-y-5">
            <Field
              label="Sample username"
              required
              autoComplete="off"
              value={name}
              onChange={event => setName(event.target.value)}
              description="Remove the space to clear the example error."
              error={!name ? "Enter a username." : /\s/.test(name) ? "Use a name without spaces." : undefined}
            />
            <Field label="Sample account" disabled defaultValue="Demo inbox" />
            <Field
              label="Sample password"
              description="Try the eye button with a made-up password."
              autoComplete="off"
              renderControl={props => <PasswordInput {...props} />}
            />
            <Field
              label="Sample verification code"
              description="Type or paste 012345 to try a leading zero. No code is sent."
              error={code && code.length !== 6 ? "Enter all six digits." : undefined}
              required
              renderControl={({ id, required, "aria-invalid": invalid, "aria-describedby": description }) => (
                <OTPInput
                  id={id}
                  required={required}
                  aria-invalid={invalid}
                  aria-describedby={description}
                  value={code}
                  onChange={event => setCode(event.target.value)}
                />
              )}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Feedback preferences</CardTitle></CardHeader>
          <CardContent className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="demo-accept">Accept anonymous feedback</Label>
              <Switch id="demo-accept" checked={acceptFeedback} onCheckedChange={setAcceptFeedback} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="demo-alerts" disabled={!acceptFeedback}>Notify me about new feedback</Label>
              <Switch id="demo-alerts" defaultChecked disabled={!acceptFeedback} />
            </div>
            <Separator />
            <div className="flex items-center gap-3">
              <Checkbox id="demo-unread" defaultChecked />
              <Label htmlFor="demo-unread">Show unread messages first</Label>
            </div>
            <div className="flex items-center gap-3">
              <Checkbox id="demo-selected" defaultChecked="indeterminate" />
              <Label htmlFor="demo-selected">Select all sample messages</Label>
            </div>
            <div className="flex items-center gap-3">
              <Checkbox id="demo-archive" disabled />
              <Label htmlFor="demo-archive">Include archived messages</Label>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <Checkbox
                  id="demo-confirm"
                  checked={confirmed}
                  onCheckedChange={value => setConfirmed(value === true)}
                  required
                  aria-invalid={!confirmed}
                  aria-describedby={confirmed ? undefined : "demo-confirm-error"}
                />
                <Label htmlFor="demo-confirm">I reviewed the sample settings</Label>
              </div>
              {!confirmed && (
                <p id="demo-confirm-error" className="text-sm text-destructive">
                  Check this box to clear the example error.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  )
}

export function NotificationDemo() {
  const pending = useRef<{ id: string | number; timer: number } | null>(null)

  function dismissLoading() {
    if (!pending.current) return
    window.clearTimeout(pending.current.timer)
    notify.dismiss(pending.current.id)
    pending.current = null
  }

  useEffect(() => {
    return () => dismissLoading()
  }, [])

  function showLoading() {
    dismissLoading()
    const id = notify.loading()
    pending.current = { id, timer: window.setTimeout(dismissLoading, 3000) }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notifications</CardTitle>
        <CardDescription>Preview a Sonner toast. These examples don’t save changes.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={notify.success}>Success</Button>
        <Button type="button" size="sm" variant="destructive" onClick={notify.error}>Error</Button>
        <Button type="button" size="sm" variant="outline" onClick={notify.info}>Info</Button>
        <Button type="button" size="sm" variant="secondary" onClick={showLoading}>Loading</Button>
        <Button type="button" size="sm" variant="ghost" onClick={dismissLoading}>Dismiss loading</Button>
      </CardContent>
    </Card>
  )
}
