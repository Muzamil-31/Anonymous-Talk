// @vitest-environment jsdom
import * as React from "react"
import { hydrateRoot, type Root } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { PageContainer } from "@/components/layout/page-container"
import { SectionHeading } from "@/components/layout/section-heading"
import { ThemeSwitcher } from "@/components/layout/theme-switcher"
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog"
import { EmptyState } from "@/components/shared/empty-state"
import { ErrorState } from "@/components/shared/error-state"
import { LoadingState } from "@/components/shared/loading-state"
import { Button } from "@/components/ui/button"

const setTheme = vi.hoisted(() => vi.fn())
vi.mock("next-themes", () => ({ useTheme: () => ({ theme: "dark", setTheme }) }))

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
  setTheme.mockClear()
  vi.unstubAllGlobals()
})

function ConfirmExample({ confirm }: { confirm: () => Promise<void> }) {
  const [open, setOpen] = React.useState(false)
  return (
    <ConfirmationDialog
      open={open} onOpenChange={setOpen} onConfirm={confirm}
      trigger={<Button>Remove sample</Button>}
      title="Delete sample?" description="Only this example will be affected."
      variant="destructive" confirmLabel="Delete" pendingLabel="Deleting"
    />
  )
}

describe("Application components", () => {
  it("hydrates a neutral theme trigger before showing the provider selection", async () => {
    const host = document.createElement("div")
    document.body.appendChild(host)
    const recover = vi.fn()
    let root: Root | undefined
    try {
      host.innerHTML = renderToString(<ThemeSwitcher />)
      expect(host.querySelector("button")?.textContent).toBe("Theme")
      await act(async () => {
        root = hydrateRoot(host, <ThemeSwitcher />, { onRecoverableError: recover })
      })
      expect(screen.getByRole("button", { name: "Change theme, current selection Dark" })).toBe(host.querySelector("button"))
      expect(recover).not.toHaveBeenCalled()
      expect(setTheme).not.toHaveBeenCalled()
    } finally {
      act(() => root?.unmount())
      host.remove()
    }
  })

  it("sends a selection to the application provider in application mode", async () => {
    render(<ThemeSwitcher />)
    fireEvent.keyDown(screen.getByRole("button"), { key: "Enter" })
    expect((await screen.findByRole("menuitemradio", { name: "Dark" })).getAttribute("aria-checked")).toBe("true")
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Light" }))
    expect(setTheme).toHaveBeenCalledWith("light")
    expect(setTheme).toHaveBeenCalledTimes(1)
  })

  it("sends preview changes only to the controlled callback", async () => {
    const change = vi.fn()
    render(<ThemeSwitcher value="light" onValueChange={change} />)
    fireEvent.keyDown(screen.getByRole("button", { name: /selection Light/ }), { key: "Enter" })
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "System" }))
    expect(change).toHaveBeenCalledWith("system")
    expect(setTheme).not.toHaveBeenCalled()
  })

  it("renders heading hierarchy, empty inbox copy and caller-provided actions", () => {
    const action = vi.fn()
    render(
      <PageContainer width="narrow" className="example">
        <SectionHeading level={1} title="Inbox" action={<Button>Preferences</Button>} />
        <EmptyState title="No messages" description="Share your link to receive feedback."
          action={<Button onClick={action}>Share link</Button>} />
      </PageContainer>
    )
    expect(screen.getByRole("heading", { level: 1, name: "Inbox" }).closest(".example")).not.toBeNull()
    expect(screen.getByRole("button", { name: "Preferences" })).toBeTruthy()
    expect(screen.getByText("No messages")).toBeTruthy()
    expect(screen.getByText("Share your link to receive feedback.")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Share link" }))
    expect(action).toHaveBeenCalledTimes(1)
  })

  it("retries only on request and blocks retries while pending or disabled", () => {
    const retry = vi.fn()
    const view = render(<ErrorState reason="inbox" onRetry={retry} />)
    expect(screen.getByRole("alert").textContent).toMatch(/load your inbox/)
    expect(retry).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    view.rerender(<ErrorState retrying onRetry={retry} />)
    fireEvent.click(screen.getByRole("button", { name: /Retrying/ }))
    view.rerender(<ErrorState disabled onRetry={retry} />)
    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(retry).toHaveBeenCalledTimes(1)
    view.rerender(<ErrorState />)
    expect(screen.queryByRole("button")).toBeNull()
  })

  it.each(["page", "section"] as const)("announces %s loading once and hides skeletons", variant => {
    const { container } = render(<LoadingState variant={variant} />)
    expect(screen.getByRole("status").textContent).toBe(`Loading ${variant}…`)
    const placeholders = container.querySelectorAll('[data-slot="skeleton"]')
    expect(placeholders.length).toBeGreaterThan(0)
    placeholders.forEach(node => expect(node.getAttribute("aria-hidden")).toBe("true"))
  })

  it("prevents duplicate confirmations and Escape dismissal until the operation succeeds", async () => {
    let finish!: () => void
    const pending = new Promise<void>(resolve => { finish = resolve })
    const confirm = vi.fn(() => pending)
    render(<ConfirmExample confirm={confirm} />)
    const trigger = screen.getByRole("button", { name: "Remove sample" })
    fireEvent.click(trigger)
    const action = await screen.findByRole("button", { name: "Delete" })
    fireEvent.click(action)
    fireEvent.click(action)
    fireEvent.keyDown(action, { key: "Escape" })
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(screen.getByRole("alertdialog").getAttribute("aria-busy")).toBe("true")
    expect(screen.getByRole("button", { name: "Deleting" }).getAttribute("aria-disabled")).toBe("true")
    expect(screen.getByRole("button", { name: "Cancel" }).matches(":disabled")).toBe(true)
    await act(async () => { finish(); await pending })
    await waitFor(() => expect(document.activeElement).toBe(trigger))
    expect(screen.queryByRole("alertdialog")).toBeNull()
  })

  it("keeps the same dialog open on failure, conceals error details and permits an explicit retry", async () => {
    const confirm = vi.fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error("private failure details"))
      .mockResolvedValueOnce(undefined)
    render(<ConfirmExample confirm={confirm} />)
    fireEvent.click(screen.getByRole("button", { name: "Remove sample" }))
    const dialog = await screen.findByRole("alertdialog")
    fireEvent.click(screen.getByRole("button", { name: "Delete" }))
    expect((await screen.findByRole("alert")).textContent).toMatch(/try again or cancel/)
    expect(document.body.textContent).not.toContain("private failure details")
    expect(screen.getByRole("alertdialog")).toBe(dialog)
    expect(confirm).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole("button", { name: "Delete" }))
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    expect(confirm).toHaveBeenCalledTimes(2)
  })
})
