"use client"

import Link from "next/link"
import { Menu } from "lucide-react"

import { ThemeSwitcher } from "@/components/layout/theme-switcher"
import { Button } from "@/components/ui/button"
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"

export function MobileNav() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="icon-lg" aria-label="Open navigation">
          <Menu aria-hidden="true" className="size-5" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Anonymous Talk</DialogTitle>
          <DialogDescription className="sr-only">Navigate the site or change your theme.</DialogDescription>
        </DialogHeader>
        <nav aria-label="Mobile" className="grid gap-2">
          <DialogClose asChild>
            <Link href="/#features" className="rounded-md px-2 py-3 text-sm font-medium hover:bg-muted">Features</Link>
          </DialogClose>
          <DialogClose asChild>
            <Link href="/#how-it-works" className="rounded-md px-2 py-3 text-sm font-medium hover:bg-muted">How it works</Link>
          </DialogClose>
          <Separator />
          <div className="flex items-center justify-between px-2 py-3 text-sm">
            Appearance <ThemeSwitcher />
          </div>
          <DialogClose asChild>
            <Button asChild variant="outline" size="lg"><Link href="/sign-in" prefetch={false}>Sign in</Link></Button>
          </DialogClose>
          <DialogClose asChild>
            <Button asChild size="lg"><Link href="/sign-up" prefetch={false}>Get started</Link></Button>
          </DialogClose>
        </nav>
      </DialogContent>
    </Dialog>
  )
}
