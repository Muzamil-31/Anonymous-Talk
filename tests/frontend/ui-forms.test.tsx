// @vitest-environment jsdom
import * as React from "react"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { Controller, useForm } from "react-hook-form"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { OTPInput } from "@/components/auth/otp-input"
import { PasswordInput } from "@/components/auth/password-input"
import { Checkbox } from "@/components/ui/checkbox"
import { Field } from "@/components/ui/field"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { otpPolicy } from "@/constants/auth"
import { verifyOtpSchema } from "@/schemas/auth.schema"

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

type Values = { name: string; password: string; otp: string; consent: boolean; accepting: boolean }

function SampleForm({ submit }: { submit: (values: Values) => void }) {
  const { register, handleSubmit, control, formState: { errors } } = useForm<Values>({
    defaultValues: { consent: false, accepting: false },
  })
  return (
    <form noValidate onSubmit={handleSubmit(values => submit(values))}>
      <Field label="Name" description="Choose a name" error={errors.name?.message}
        required {...register("name", { required: "Enter a name" })} />
      <Label htmlFor="password">Password</Label>
      <PasswordInput id="password" {...register("password")} />
      <Label htmlFor="otp">Code</Label>
      <OTPInput id="otp" {...register("otp")} />
      <Controller control={control} name="consent" render={({ field }) => (
        <Checkbox aria-label="Consent" checked={field.value} onCheckedChange={field.onChange} ref={field.ref} />
      )} />
      <Controller control={control} name="accepting" render={({ field }) => (
        <Switch aria-label="Accept feedback" checked={field.value} onCheckedChange={field.onChange} ref={field.ref} />
      )} />
      <button type="submit">Submit sample</button>
    </form>
  )
}

describe("Form components", () => {
  it("submits registered text and controlled Radix values through React Hook Form", async () => {
    const submit = vi.fn()
    render(<SampleForm submit={submit} />)
    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: "Demo" } })
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "sample-only" } })
    fireEvent.input(screen.getByLabelText("Code"), { target: { value: "0a12345" } })
    fireEvent.click(screen.getByRole("checkbox", { name: "Consent" }))
    fireEvent.click(screen.getByRole("switch", { name: "Accept feedback" }))
    fireEvent.click(screen.getByRole("button", { name: "Submit sample" }))
    await waitFor(() => expect(submit).toHaveBeenCalledWith({
      name: "Demo", password: "sample-only", otp: "012345", consent: true, accepting: true,
    }))
    expect(submit).toHaveBeenCalledTimes(1)
  })

  it("links the validation alert and hint, focuses the invalid field and clears the error on correction", async () => {
    const submit = vi.fn()
    render(<SampleForm submit={submit} />)
    fireEvent.click(screen.getByRole("button", { name: "Submit sample" }))
    const error = await screen.findByRole("alert")
    const name = screen.getByRole("textbox", { name: "Name", description: "Choose a name Enter a name" })
    expect(name.getAttribute("aria-invalid")).toBe("true")
    expect(name.getAttribute("aria-describedby")?.split(" ")).toContain(error.id)
    await waitFor(() => expect(document.activeElement).toBe(name))
    expect(submit).not.toHaveBeenCalled()
    fireEvent.change(name, { target: { value: "Demo" } })
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull())
    expect(name.getAttribute("aria-invalid")).toBeNull()
  })

  it("toggles the same password input without submitting or losing its value", () => {
    const submit = vi.fn((event: React.FormEvent) => event.preventDefault())
    const ref = React.createRef<HTMLInputElement>()
    render(<form onSubmit={submit}><PasswordInput ref={ref} autoComplete="new-password" defaultValue="fictional" /></form>)
    const original = ref.current
    expect(original?.type).toBe("password")
    expect(original?.autocomplete).toBe("new-password")
    fireEvent.click(screen.getByRole("button", { name: "Show password" }))
    expect(original?.type).toBe("text")
    fireEvent.click(screen.getByRole("button", { name: "Hide password" }))
    expect(ref.current).toBe(original)
    expect(original?.type).toBe("password")
    expect(original?.value).toBe("fictional")
    expect(submit).not.toHaveBeenCalled()
  })

  it("allows a numeric paste and preserves leading zeros through the resulting input event", () => {
    const input = React.createRef<HTMLInputElement>()
    render(<OTPInput ref={input} aria-label="Code" />)
    const code = screen.getByRole("textbox", { name: "Code" })
    const digits = "001234"
    expect(fireEvent.paste(code, { clipboardData: { getData: () => digits } })).toBe(true)
    // jsdom does not perform the browser's default insertion after a paste.
    fireEvent.input(code, { inputType: "insertFromPaste", data: digits, target: { value: digits } })
    expect(input.current?.value).toBe(digits)
    expect(input.current?.inputMode).toBe("numeric")
    expect(input.current?.autocomplete).toBe("one-time-code")
    expect(input.current?.maxLength).toBe(otpPolicy.digits)
    expect(input.current?.minLength).toBe(otpPolicy.digits)
  })

  it.each(["012345", "000000", "12345", "1234567", "12a456", ""])(
    "matches the shared OTP schema for %j", value => {
      render(<OTPInput aria-label="Code" required defaultValue={value} />)
      const input = screen.getByRole("textbox", { name: "Code" }) as HTMLInputElement
      expect(input.checkValidity()).toBe(verifyOtpSchema.shape.otp.safeParse(value).success)
    }
  )

  it("keeps disabled controls unchanged and exposes invalid state", () => {
    render(<>
      <Checkbox disabled aria-invalid defaultChecked="indeterminate" aria-label="Selection" />
      <Switch disabled defaultChecked aria-label="Feedback" />
      <OTPInput disabled aria-invalid aria-label="Code" />
    </>)
    const checkbox = screen.getByRole("checkbox")
    const toggle = screen.getByRole("switch")
    fireEvent.click(checkbox)
    fireEvent.click(toggle)
    expect(checkbox.getAttribute("aria-checked")).toBe("mixed")
    expect(toggle.getAttribute("aria-checked")).toBe("true")
    for (const node of [checkbox, screen.getByRole("textbox")]) {
      expect(node.matches(":disabled")).toBe(true)
      expect(node.getAttribute("aria-invalid")).toBe("true")
    }
  })
})
