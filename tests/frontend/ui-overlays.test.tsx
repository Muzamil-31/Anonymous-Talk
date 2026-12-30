// @vitest-environment jsdom
import * as React from "react"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

beforeEach(() => {
  if (!globalThis.ResizeObserver) {
    vi.stubGlobal("ResizeObserver", class {
      observe() {}
      unobserve() {}
      disconnect() {}
    })
  }
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("Interactive UI overlays", () => {
  it("portals into the preview, traps Tab at the boundary and returns focus after Escape", async () => {
    const host = document.createElement("div")
    host.className = "dark"
    document.body.appendChild(host)
    try {
      render(
        <Dialog>
          <DialogTrigger asChild><Button>Details</Button></DialogTrigger>
          <DialogContent container={host}>
            <DialogTitle>Inbox details</DialogTitle>
            <DialogDescription>Sample messages</DialogDescription>
            <button type="button">First control</button>
          </DialogContent>
        </Dialog>
      )
      const trigger = screen.getByRole("button", { name: "Details" })
      trigger.focus()
      fireEvent.click(trigger)
      const dialog = await within(host).findByRole("dialog", { name: "Inbox details", description: "Sample messages" })
      expect(dialog.closest(".dark")).toBe(host)
      const close = within(dialog).getByRole("button", { name: "Close dialog" })
      close.focus()
      fireEvent.keyDown(close, { key: "Tab" })
      expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "First control" }))
      fireEvent.keyDown(document.activeElement!, { key: "Escape" })
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
      await waitFor(() => expect(document.activeElement).toBe(trigger))
    } finally {
      cleanup()
      host.remove()
    }
  })

  it("focuses Cancel first and cancels without invoking the destructive action", async () => {
    const confirm = vi.fn()
    render(
      <AlertDialog>
        <AlertDialogTrigger asChild><Button>Remove sample</Button></AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogTitle>Remove message?</AlertDialogTitle>
          <AlertDialogDescription>Only this example is affected.</AlertDialogDescription>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={confirm}>Remove</AlertDialogAction>
        </AlertDialogContent>
      </AlertDialog>
    )
    const trigger = screen.getByRole("button", { name: "Remove sample" })
    fireEvent.click(trigger)
    const cancel = await screen.findByRole("button", { name: "Cancel" })
    await waitFor(() => expect(document.activeElement).toBe(cancel))
    fireEvent.click(cancel)
    await waitFor(() => expect(document.activeElement).toBe(trigger))
    expect(screen.queryByRole("alertdialog")).toBeNull()
    expect(confirm).not.toHaveBeenCalled()
  })

  it("opens the menu with the keyboard, skips a disabled item and selects with Enter", async () => {
    const select = vi.fn()
    render(
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button>Actions</Button></DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem disabled>Unavailable</DropdownMenuItem>
          <DropdownMenuItem onSelect={select}>Save</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    )
    const trigger = screen.getByRole("button", { name: "Actions" })
    trigger.focus()
    fireEvent.keyDown(trigger, { key: "ArrowDown" })
    const item = await screen.findByRole("menuitem", { name: "Save" })
    await waitFor(() => expect(document.activeElement).toBe(item))
    fireEvent.keyDown(item, { key: "Enter" })
    expect(select).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(document.activeElement).toBe(trigger))
    expect(screen.queryByRole("menu")).toBeNull()
  })

  it("adds a tooltip description on focus without replacing the icon button name", async () => {
    const ref = React.createRef<HTMLButtonElement>()
    render(
      <TooltipProvider delayDuration={0}>
        <Tooltip>
          <TooltipTrigger asChild><Button ref={ref} aria-label="Save message" size="icon" /></TooltipTrigger>
          <TooltipContent>Keep for later</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    )
    act(() => ref.current?.focus())
    const tooltip = await screen.findByRole("tooltip")
    expect(tooltip.textContent).toBe("Keep for later")
    expect(screen.getByRole("button", { name: "Save message", description: "Keep for later" })).toBe(ref.current)
    act(() => ref.current?.blur())
    await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull())
  })
})
