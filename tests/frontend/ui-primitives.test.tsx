// @vitest-environment jsdom
import * as React from "react"
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"

afterEach(cleanup)

describe("Core UI primitives", () => {
  it("associates labels and forwards native attributes and refs to the actual controls", () => {
    const input = React.createRef<HTMLInputElement>()
    const textarea = React.createRef<HTMLTextAreaElement>()
    render(
      <>
        <Label htmlFor="subject">Subject</Label>
        <Input id="subject" ref={input} name="subject" required maxLength={40} />
        <Label htmlFor="body">Message</Label>
        <Textarea id="body" ref={textarea} rows={6} defaultValue="Sample" />
      </>
    )
    expect(screen.getByRole("textbox", { name: "Subject" })).toBe(input.current)
    expect(input.current?.name).toBe("subject")
    expect(input.current?.required).toBe(true)
    expect(input.current?.maxLength).toBe(40)
    expect(screen.getByRole("textbox", { name: "Message" })).toBe(textarea.current)
    expect(textarea.current?.rows).toBe(6)
    expect(textarea.current?.value).toBe("Sample")
  })

  it.each([Input, Textarea])("preserves disabled and invalid semantics on %s", Control => {
    render(<Control disabled aria-invalid="true" aria-label="Draft" />)
    const element = screen.getByRole("textbox", { name: "Draft" })
    expect(element.matches(":disabled")).toBe(true)
    expect(element.getAttribute("aria-invalid")).toBe("true")
    element.focus()
    expect(document.activeElement).not.toBe(element)
  })

  it("announces one loading status while keeping decorative indicators hidden", () => {
    render(
      <>
        <Spinner label="Fetching messages" />
        <Spinner decorative data-testid="decoration" />
        <Skeleton data-testid="placeholder" />
      </>
    )
    expect(screen.getByRole("status").textContent).toBe("Fetching messages")
    for (const id of ["decoration", "placeholder"]) {
      expect(screen.getByTestId(id).getAttribute("aria-hidden")).toBe("true")
    }
  })

  it("exposes only semantic separators and communicates vertical orientation", () => {
    render(<><Separator /><Separator orientation="vertical" decorative={false} /></>)
    expect(screen.getByRole("separator").getAttribute("aria-orientation")).toBe("vertical")
  })
})
