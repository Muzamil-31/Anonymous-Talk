// @vitest-environment jsdom
import { useState } from "react"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { VerifyOtpForm } from "@/components/auth/verify-otp-form"
import { otpPolicy } from "@/constants/auth"
import { ApiClientError } from "@/lib/client/api-error"
import { PendingRegistrationProvider, usePendingRegistration } from "@/providers/pending-registration-provider"

const mocks = vi.hoisted(() => ({
  verify: vi.fn(),
  resend: vi.fn(),
  replace: vi.fn(),
  info: vi.fn(),
  signIn: vi.fn(),
  session: vi.fn(),
  network: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  usePathname: () => "/verify",
  useRouter: () => ({ replace: mocks.replace }),
}))
vi.mock("next-auth/react", () => ({ signIn: mocks.signIn, getSession: mocks.session }))
vi.mock("@/components/ui/sonner", () => ({ notify: { info: mocks.info } }))
vi.mock("@/lib/client/api-client", () => ({
  apiClient: { verifyOtp: mocks.verify, resendOtp: mocks.resend },
}))

const email = "river@example.test"
const digits = "0".repeat(otpPolicy.digits - 1) + "1"
const accepted = { success: true, message: "Request successful.", data: null }
const cooldownMs = otpPolicy.resendCooldownSeconds * 1000

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset()
  vi.stubGlobal("fetch", mocks.network.mockRejectedValue(new Error("Unexpected network call")))
  mocks.verify.mockResolvedValue(accepted)
  mocks.resend.mockResolvedValue(accepted)
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  expect(mocks.network).not.toHaveBeenCalled()
})

// Mount the form only after the provider has recorded the sign-up acceptance.
function PendingFlow() {
  const registration = usePendingRegistration()
  const [showForm, setShowForm] = useState(false)
  if (showForm) return <VerifyOtpForm />
  return (
    <>
      <button onClick={() => registration?.remember(email)}>Record registration</button>
      <button onClick={() => setShowForm(true)}>Open verification</button>
    </>
  )
}

function mountPending(elapsed = 0) {
  render(<PendingRegistrationProvider><PendingFlow /></PendingRegistrationProvider>)
  fireEvent.click(screen.getByRole("button", { name: "Record registration" }))
  if (elapsed) vi.setSystemTime(Date.now() + elapsed)
  fireEvent.click(screen.getByRole("button", { name: "Open verification" }))
}

function mountDirect() {
  render(<PendingRegistrationProvider><VerifyOtpForm /></PendingRegistrationProvider>)
}

const codeField = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Verification code" })
const addressField = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Registration email" })
const verifyButton = () => screen.getByRole<HTMLButtonElement>("button", { name: /^Verify email$|^Verifying/ })
const resendButton = () => screen.getByRole<HTMLButtonElement>("button", { name: /^Resend |^Requesting/ })

function enterCode(value = digits) {
  fireEvent.change(codeField(), { target: { value } })
}

function enterEmail(value = email) {
  fireEvent.change(addressField(), { target: { value } })
}

function hold(request: typeof mocks.verify) {
  let finish!: () => void
  request.mockReturnValueOnce(new Promise(resolve => {
    finish = () => resolve(accepted)
  }))
  return async () => {
    await act(async () => { finish() })
  }
}

async function advance(ms: number) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms) })
}

describe("Verification form and accessible validation", () => {
  it("OTP-01 masks the pending email and exposes a single labeled code input", () => {
    mountPending()
    expect(screen.getByText("r•••@e•••")).toBeTruthy()
    expect(document.body.textContent?.includes(email)).toBe(false)
    expect(screen.getAllByRole("textbox")).toHaveLength(1)
    expect(codeField().required).toBe(true)
    expect(codeField().autocomplete).toBe("one-time-code")
  })

  it("OTP-02 requests email re-entry when opened without a registration", () => {
    mountDirect()
    expect(addressField().type).toBe("email")
    expect(addressField().value).toBe("")
    expect(codeField().value).toBe("")
    expect(mocks.verify).not.toHaveBeenCalled()
    expect(mocks.resend).not.toHaveBeenCalled()
  })

  it("OTP-03 associates an empty-code error with the input and focuses it", () => {
    mountPending()
    fireEvent.click(verifyButton())
    const alert = screen.getByRole("alert")
    expect(codeField().getAttribute("aria-invalid")).toBe("true")
    expect(codeField().getAttribute("aria-describedby")?.split(" ")).toContain(alert.id)
    expect(document.activeElement).toBe(codeField())
    expect(mocks.verify).not.toHaveBeenCalled()
  })

  it("OTP-04 rejects an incomplete code without calling verification", () => {
    mountPending()
    enterCode(digits.slice(1))
    fireEvent.click(verifyButton())
    expect(screen.getByRole("alert").textContent).toContain(`all ${otpPolicy.digits} digits`)
    expect(mocks.verify).not.toHaveBeenCalled()
  })

  it("OTP-05 rejects malformed email during manual verification", () => {
    mountDirect()
    enterEmail("invalid")
    enterCode()
    fireEvent.click(verifyButton())
    expect(addressField().getAttribute("aria-invalid")).toBe("true")
    expect(document.activeElement).toBe(addressField())
    expect(mocks.verify).not.toHaveBeenCalled()
  })

  it("OTP-06 waits for explicit submission after all digits are entered", async () => {
    mountPending()
    enterCode()
    await act(async () => { await Promise.resolve() })
    expect(verifyButton().disabled).toBe(false)
    expect(mocks.verify).not.toHaveBeenCalled()
    expect(mocks.replace).not.toHaveBeenCalled()
  })

  it("OTP-07 preserves leading zeros in the submitted string", async () => {
    mountPending()
    enterCode()
    fireEvent.click(verifyButton())
    await screen.findByRole("status")
    expect(mocks.verify.mock.calls[0][0].otp === digits).toBe(true)
  })

  it("OTP-08 clears the masked registration and code and focuses the new email field", async () => {
    mountPending()
    enterCode()
    fireEvent.click(screen.getByRole("button", { name: "Use another email" }))
    expect(screen.queryByText("r•••@e•••")).toBeNull()
    expect(addressField().value).toBe("")
    expect(codeField().value).toBe("")
    await waitFor(() => {
      expect(document.activeElement).toBe(addressField())
    })
  })
})

describe("Verification submission and navigation", () => {
  it("OTP-09 sends only the pending email and code with an active signal", async () => {
    mountPending()
    enterCode()
    fireEvent.click(verifyButton())
    await screen.findByRole("status")
    expect(mocks.verify).toHaveBeenCalledTimes(1)
    const [body, signal] = mocks.verify.mock.calls[0]
    expect(Object.keys(body).sort()).toEqual(["email", "otp"])
    expect(body.email).toBe(email)
    expect(body.otp === digits).toBe(true)
    expect(signal).toBeInstanceOf(AbortSignal)
    expect(signal.aborted).toBe(false)
  })

  it("OTP-10 normalizes manually entered email before verification", async () => {
    mountDirect()
    enterEmail(email.toUpperCase())
    enterCode()
    fireEvent.click(verifyButton())
    await screen.findByRole("status")
    expect(mocks.verify.mock.calls[0][0].email).toBe(email)
  })

  it("OTP-11 replaces the route exactly once after verification succeeds", async () => {
    const finish = hold(mocks.verify)
    mountPending()
    enterCode()
    fireEvent.click(verifyButton())
    expect(mocks.replace).not.toHaveBeenCalled()
    await finish()
    expect(mocks.replace).toHaveBeenCalledExactlyOnceWith("/sign-in")
  })

  it("OTP-12 does not sign in or initiate session retrieval on success", async () => {
    mountPending()
    enterCode()
    fireEvent.click(verifyButton())
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledTimes(1))
    expect(mocks.signIn).not.toHaveBeenCalled()
    expect(mocks.session).not.toHaveBeenCalled()
  })

  it("OTP-13 uses the shared generic verification error without guessing the cause", async () => {
    const failure = new ApiClientError(422, "INVALID_VERIFICATION")
    mocks.verify.mockRejectedValueOnce(failure)
    mountPending()
    enterCode()
    fireEvent.click(verifyButton())
    expect((await screen.findByRole("alert")).textContent).toBe(failure.message)
    expect(mocks.replace).not.toHaveBeenCalled()
    expect(mocks.resend).not.toHaveBeenCalled()
  })

  it("OTP-14 reports verification rate limiting without retrying or navigating", async () => {
    vi.useFakeTimers()
    mocks.verify.mockRejectedValueOnce(new ApiClientError(429, "RATE_LIMITED"))
    mountPending()
    enterCode()
    fireEvent.click(verifyButton())
    await advance(cooldownMs)
    expect(screen.getByRole("alert").textContent).toMatch(/Too many verification attempts/)
    expect(mocks.verify).toHaveBeenCalledTimes(1)
    expect(mocks.replace).not.toHaveBeenCalled()
  })

  it("OTP-15 conceals unexpected verification error details", async () => {
    mocks.verify.mockRejectedValueOnce(new Error("internal transport detail"))
    mountPending()
    enterCode()
    fireEvent.click(verifyButton())
    expect((await screen.findByRole("alert")).textContent).toMatch(/try again later/i)
    expect(document.body.textContent).not.toContain("internal transport detail")
    expect(mocks.replace).not.toHaveBeenCalled()
  })

  it("OTP-16 clears and refocuses the enabled code field after failure", async () => {
    mocks.verify.mockRejectedValueOnce(new ApiClientError(422, "INVALID_VERIFICATION"))
    mountPending()
    enterCode()
    verifyButton().focus()
    fireEvent.click(verifyButton())
    await screen.findByRole("alert")
    expect(codeField().value.length).toBe(0)
    expect(codeField().disabled).toBe(false)
    expect(verifyButton().disabled).toBe(false)
    await waitFor(() => {
      expect(document.activeElement).toBe(codeField())
    })
  })
})

describe("Verification and resend concurrency", () => {
  it("OTP-17 marks the form busy and disables conflicting controls while verifying", async () => {
    const finish = hold(mocks.verify)
    mountPending()
    enterCode()
    fireEvent.click(verifyButton())
    expect(verifyButton().form?.getAttribute("aria-busy")).toBe("true")
    expect(verifyButton().textContent).toMatch(/Verifying/)
    expect(verifyButton().disabled).toBe(true)
    expect(codeField().disabled).toBe(true)
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Use another email" }).disabled).toBe(true)
    await finish()
  })

  it("OTP-18 guards repeated form submission independently of button disabling", async () => {
    const finish = hold(mocks.verify)
    mountPending()
    enterCode()
    const form = verifyButton().form!
    act(() => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })
    expect(mocks.verify).toHaveBeenCalledTimes(1)
    await finish()
    expect(mocks.replace).toHaveBeenCalledTimes(1)
  })

  it("OTP-19 blocks an otherwise eligible resend while verification is pending", async () => {
    const finish = hold(mocks.verify)
    mountDirect()
    enterEmail()
    enterCode()
    expect(resendButton().disabled).toBe(false)
    fireEvent.click(verifyButton())
    expect(resendButton().disabled).toBe(true)
    fireEvent.click(resendButton())
    expect(mocks.resend).not.toHaveBeenCalled()
    await finish()
  })

  it("OTP-20 prevents form submission during a pending resend", async () => {
    const finish = hold(mocks.resend)
    mountDirect()
    enterEmail()
    enterCode()
    fireEvent.click(resendButton())
    expect(verifyButton().disabled).toBe(true)
    expect(addressField().disabled).toBe(true)
    fireEvent.submit(verifyButton().form!)
    expect(mocks.verify).not.toHaveBeenCalled()
    await finish()
    expect(verifyButton().disabled).toBe(false)
  })

  it("OTP-21 aborts both request types on unmount and ignores delayed successes", async () => {
    for (const request of [mocks.verify, mocks.resend]) {
      const finish = hold(request)
      const view = render(<PendingRegistrationProvider><VerifyOtpForm /></PendingRegistrationProvider>)
      enterEmail()
      enterCode()
      fireEvent.click(request === mocks.verify ? verifyButton() : resendButton())
      const signal: AbortSignal = request.mock.calls[0][1]
      expect(signal.aborted).toBe(false)
      view.unmount()
      expect(signal.aborted).toBe(true)
      await finish()
      expect(mocks.replace).not.toHaveBeenCalled()
      expect(mocks.info).not.toHaveBeenCalled()
    }
  })
})

describe("Resend cooldown and recovery", () => {
  beforeEach(() => { vi.useFakeTimers() })

  it("OTP-22 starts a policy-length cooldown on accepted registration", () => {
    mountPending()
    expect(resendButton().textContent).toBe(`Resend in ${otpPolicy.resendCooldownSeconds}s`)
    expect(resendButton().disabled).toBe(true)
    expect(mocks.resend).not.toHaveBeenCalled()
  })

  it("OTP-23 accounts for elapsed time before mounting and a suspended clock", async () => {
    mountPending(10_000)
    await advance(0)
    expect(resendButton().textContent).toBe(`Resend in ${otpPolicy.resendCooldownSeconds - 10}s`)
    vi.setSystemTime(Date.now() + 15_000)
    await advance(1000)
    expect(resendButton().textContent).toBe(`Resend in ${otpPolicy.resendCooldownSeconds - 26}s`)
  })

  it("OTP-24 keeps resend disabled until the last millisecond of the cooldown", async () => {
    mountPending()
    await advance(cooldownMs - 1)
    expect(resendButton().disabled).toBe(true)
    fireEvent.click(resendButton())
    expect(mocks.resend).not.toHaveBeenCalled()
  })

  it("OTP-25 enables resend at expiry without automatically requesting a code", async () => {
    mountPending()
    await advance(cooldownMs)
    expect(resendButton().disabled).toBe(false)
    expect(resendButton().textContent).toBe("Resend code")
    expect(mocks.resend).not.toHaveBeenCalled()
  })

  it("OTP-26 validates the fallback email before requesting a resend", () => {
    mountDirect()
    enterEmail("invalid")
    fireEvent.click(resendButton())
    expect(addressField().getAttribute("aria-invalid")).toBe("true")
    expect(screen.getByRole("alert").textContent).toMatch(/email address/)
    expect(mocks.resend).not.toHaveBeenCalled()
  })

  it("OTP-27 sends only the email, acknowledges without promising delivery and restarts cooldown", async () => {
    mountPending()
    await advance(cooldownMs)
    enterCode()
    fireEvent.click(resendButton())
    await advance(0)
    expect(mocks.resend).toHaveBeenCalledExactlyOnceWith({ email }, expect.any(AbortSignal))
    expect(mocks.info).toHaveBeenCalledExactlyOnceWith()
    expect(screen.getByRole("status").textContent).toBe("Request received. If eligible, check your inbox for the latest code.")
    expect(codeField().value.length).toBe(0)
    expect(resendButton().disabled).toBe(true)
    await advance(cooldownMs - 1)
    expect(resendButton().disabled).toBe(true)
    await advance(1)
    expect(resendButton().disabled).toBe(false)
    expect(mocks.resend).toHaveBeenCalledTimes(1)
  })

  it("OTP-28 applies a local cooldown after HTTP 429 without reporting success", async () => {
    mocks.resend.mockRejectedValueOnce(new ApiClientError(429, "RATE_LIMITED"))
    mountDirect()
    enterEmail()
    fireEvent.click(resendButton())
    await advance(0)
    expect(screen.getByRole("alert").textContent).toMatch(/Too many requests/)
    expect(mocks.info).not.toHaveBeenCalled()
    expect(resendButton().disabled).toBe(true)
    await advance(cooldownMs)
    expect(resendButton().disabled).toBe(false)
    expect(mocks.resend).toHaveBeenCalledTimes(1)
  })

  it("OTP-29 reports network failure without a success toast or automatic retry", async () => {
    mocks.resend.mockRejectedValueOnce(new ApiClientError(0, "NETWORK_ERROR"))
    mountDirect()
    enterEmail()
    fireEvent.click(resendButton())
    await advance(cooldownMs)
    expect(screen.getByRole("alert").textContent).toMatch(/process the request/)
    expect(resendButton().disabled).toBe(false)
    expect(mocks.info).not.toHaveBeenCalled()
    expect(mocks.resend).toHaveBeenCalledTimes(1)
  })

  it("OTP-30 permits only one active resend even with rapid repeated clicks", async () => {
    const finish = hold(mocks.resend)
    mountDirect()
    enterEmail()
    const button = resendButton()
    act(() => {
      fireEvent.click(button)
      fireEvent.click(button)
    })
    expect(button.disabled).toBe(true)
    expect(button.textContent).toMatch(/Requesting/)
    expect(mocks.resend).toHaveBeenCalledTimes(1)
    await finish()
    expect(mocks.info).toHaveBeenCalledTimes(1)
  })
})
