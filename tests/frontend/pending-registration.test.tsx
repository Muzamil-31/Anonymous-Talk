// @vitest-environment jsdom
import { useEffect, type ReactNode } from "react"
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react"
import { useQueryClient, type QueryClient } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { SignUpForm } from "@/components/auth/sign-up-form"
import { VerifyOtpForm } from "@/components/auth/verify-otp-form"
import { otpPolicy } from "@/constants/auth"
import { PendingRegistrationProvider, usePendingRegistration } from "@/providers/pending-registration-provider"
import { QueryProvider } from "@/providers/query-provider"

const mocks = vi.hoisted(() => ({
  path: "/sign-up",
  replace: vi.fn(),
  signUp: vi.fn(),
  verify: vi.fn(),
  resend: vi.fn(),
  checkUsername: vi.fn(),
  info: vi.fn(),
  network: vi.fn(),
  signIn: vi.fn(),
  getSession: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.path,
  useRouter: () => ({ replace: mocks.replace }),
}))
vi.mock("next-auth/react", () => ({ signIn: mocks.signIn, getSession: mocks.getSession }))
vi.mock("@/components/ui/sonner", () => ({ notify: { info: mocks.info } }))
vi.mock("@/lib/client/api-client", () => ({
  apiClient: {
    signUp: mocks.signUp,
    checkUsername: mocks.checkUsername,
    verifyOtp: mocks.verify,
    resendOtp: mocks.resend,
  },
}))

const email = "river@example.test"
const password = "z".repeat(16)
const digits = "0".repeat(otpPolicy.digits - 1) + "2"
const accepted = { success: true, message: "Request successful.", data: null }

beforeEach(() => {
  mocks.path = "/sign-up"
  for (const mock of Object.values(mocks)) {
    if (typeof mock !== "string") mock.mockReset()
  }
  vi.stubGlobal("fetch", mocks.network.mockRejectedValue(new Error("Unexpected network call")))
  mocks.signUp.mockResolvedValue(accepted)
  mocks.verify.mockResolvedValue(accepted)
  mocks.checkUsername.mockResolvedValue({ success: true, data: { available: true } })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  expect(mocks.network).not.toHaveBeenCalled()
  expect(mocks.signIn).not.toHaveBeenCalled()
  expect(mocks.getSession).not.toHaveBeenCalled()
})

function mountState() {
  return renderHook(() => usePendingRegistration(), { wrapper: PendingRegistrationProvider })
}

// Only expose presence to the DOM. Keep the real provider mounted on route changes.
function RegistrationProbe() {
  const registration = usePendingRegistration()
  return <span data-testid="registration-state">{registration?.pending ? "pending" : "empty"}</span>
}

function CacheProbe({ capture }: { capture: (client: QueryClient) => void }) {
  const client = useQueryClient()
  useEffect(() => { capture(client) }, [capture, client])
  return null
}

function Flow({ children }: { children: ReactNode }) {
  return (
    <QueryProvider>
      <PendingRegistrationProvider>
        <RegistrationProbe />
        {children}
      </PendingRegistrationProvider>
    </QueryProvider>
  )
}

function submitRegistration() {
  fireEvent.change(screen.getByRole("textbox", { name: "Username" }), { target: { value: "river_demo" } })
  fireEvent.change(screen.getByRole("textbox", { name: "Email address" }), { target: { value: email.toUpperCase() } })
  fireEvent.change(screen.getByLabelText(/^Password/, { selector: "input" }), { target: { value: password } })
  fireEvent.click(screen.getByRole("button", { name: "Create account" }))
}

function submitCode() {
  fireEvent.change(screen.getByRole("textbox", { name: "Verification code" }), { target: { value: digits } })
  fireEvent.click(screen.getByRole("button", { name: "Verify email" }))
}

async function registerAndOpenVerification() {
  const view = render(<Flow><SignUpForm /></Flow>)
  submitRegistration()
  await waitFor(() => expect(mocks.replace).toHaveBeenCalledExactlyOnceWith("/verify"))
  expect(screen.getByTestId("registration-state").textContent).toBe("pending")
  mocks.path = "/verify"
  view.rerender(<Flow><VerifyOtpForm /></Flow>)
  return view
}

describe("Pending registration state", () => {
  it("REG-01 starts with an empty registration on sign-up", () => {
    const { result } = mountState()
    expect(result.current).not.toBeNull()
    expect(result.current?.pending).toBeNull()
  })

  it("REG-02 normalizes the email and records the acceptance time", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"))
    const { result } = mountState()
    act(() => result.current!.remember(`  ${email.toUpperCase()}  `))
    expect(result.current?.pending).toEqual({ email, acceptedAt: Date.now() })
  })

  it("REG-03 rejects an invalid address and removes any previous pending email", () => {
    const { result } = mountState()
    act(() => result.current!.remember(email))
    expect(result.current?.pending).not.toBeNull()
    act(() => result.current!.remember("malformed"))
    expect(result.current?.pending).toBeNull()
  })

  it("REG-04 stores only email and acceptance time in the registration record", () => {
    const { result } = mountState()
    act(() => result.current!.remember(email))
    expect(Object.keys(result.current!.pending!).sort()).toEqual(["acceptedAt", "email"])
    expect(Number.isFinite(result.current?.pending?.acceptedAt)).toBe(true)
  })

  it("REG-05 preserves the same pending record between sign-up and verification", () => {
    const { result, rerender } = mountState()
    act(() => result.current!.remember(email))
    const pending = result.current!.pending
    expect(pending).not.toBeNull()
    mocks.path = "/verify"
    rerender()
    expect(result.current?.pending).toBe(pending)
  })

  it("REG-06 clears pending state explicitly and cancels its retention timer", () => {
    vi.useFakeTimers()
    const { result } = mountState()
    const before = vi.getTimerCount()
    act(() => result.current!.remember(email))
    expect(vi.getTimerCount()).toBe(before + 1)
    act(() => result.current!.clear())
    expect(result.current?.pending).toBeNull()
    expect(vi.getTimerCount()).toBe(before)
  })

  it("REG-07 discards registration on leaving the flow, including when returning later", () => {
    const { result, rerender } = mountState()
    act(() => result.current!.remember(email))
    expect(result.current?.pending?.email).toBe(email)
    mocks.path = "/sign-in"
    rerender()
    expect(result.current).toBeNull()
    mocks.path = "/verify"
    rerender()
    expect(result.current?.pending).toBeNull()
  })

  it("REG-08 keeps the record until the 24-hour retention deadline and then clears it", async () => {
    vi.useFakeTimers()
    const { result } = mountState()
    act(() => result.current!.remember(email))
    await act(async () => { await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000 - 1) })
    expect(result.current?.pending?.email).toBe(email)
    await act(async () => { await vi.advanceTimersByTimeAsync(1) })
    expect(result.current?.pending).toBeNull()
  })
})

describe("Registration handoff and Phase 19 compatibility", () => {
  it("REG-09 retains the normalized address only after acceptance and opens the masked view", async () => {
    let accept!: () => void
    mocks.signUp.mockReturnValueOnce(new Promise(resolve => {
      accept = () => resolve(accepted)
    }))
    const view = render(<Flow><SignUpForm /></Flow>)
    submitRegistration()
    await waitFor(() => expect(mocks.signUp).toHaveBeenCalledTimes(1))
    expect(screen.getByTestId("registration-state").textContent).toBe("empty")
    expect(mocks.replace).not.toHaveBeenCalled()
    await act(async () => { accept() })
    expect(mocks.replace).toHaveBeenCalledExactlyOnceWith("/verify")
    expect(screen.getByTestId("registration-state").textContent).toBe("pending")
    mocks.path = "/verify"
    view.rerender(<Flow><VerifyOtpForm /></Flow>)
    expect(screen.getByText("r•••@e•••")).toBeTruthy()
    expect(screen.queryByRole("textbox", { name: "Registration email" })).toBeNull()
    expect(mocks.resend).not.toHaveBeenCalled()
  })

  it("REG-10 does not retain an address or navigate after failed registration", async () => {
    mocks.signUp.mockRejectedValueOnce(new Error("Registration failed"))
    render(<Flow><SignUpForm /></Flow>)
    submitRegistration()
    await screen.findByRole("alert")
    expect(screen.getByTestId("registration-state").textContent).toBe("empty")
    expect(mocks.replace).not.toHaveBeenCalled()
    expect(mocks.info).not.toHaveBeenCalled()
  })

  it("REG-11 preserves the Phase 19 submission flow without a pending-registration provider", async () => {
    render(<QueryProvider><SignUpForm /></QueryProvider>)
    submitRegistration()
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledExactlyOnceWith("/verify"))
    expect(mocks.signUp).toHaveBeenCalledTimes(1)
    expect(mocks.info).toHaveBeenCalledExactlyOnceWith()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("REG-12 requires email re-entry after remount and permits manual verification", async () => {
    const view = await registerAndOpenVerification()
    expect(screen.getByTestId("registration-state").textContent).toBe("pending")
    view.unmount()
    render(<Flow><VerifyOtpForm /></Flow>)
    expect(screen.getByTestId("registration-state").textContent).toBe("empty")
    const field = screen.getByRole<HTMLInputElement>("textbox", { name: "Registration email" })
    expect(field.value).toBe("")
    expect(mocks.resend).not.toHaveBeenCalled()
    expect(mocks.verify).not.toHaveBeenCalled()
    fireEvent.change(field, { target: { value: email } })
    submitCode()
    await waitFor(() => expect(mocks.replace).toHaveBeenLastCalledWith("/sign-in"))
    expect(mocks.verify.mock.calls[0][0].email).toBe(email)
  })

  it("REG-13 clears pending state on verification even before the mocked route unmounts", async () => {
    await registerAndOpenVerification()
    submitCode()
    await waitFor(() => expect(mocks.replace).toHaveBeenLastCalledWith("/sign-in"))
    // The router spy leaves the provider on /verify, so navigation cannot clear it for us.
    expect(mocks.path).toBe("/verify")
    expect(screen.getByTestId("registration-state").textContent).toBe("empty")
    expect(mocks.verify.mock.calls[0][0].email).toBe(email)
    expect(mocks.replace).toHaveBeenCalledTimes(2)
  })

  it("REG-14 keeps sensitive form values out of storage writes, navigation and query caches", async () => {
    const writes = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => undefined)
    const capture = vi.fn<(client: QueryClient) => void>()
    function checkCache() {
      const client = capture.mock.calls[0][0]
      expect(client.getMutationCache().getAll()).toHaveLength(0)
      const queries = client.getQueryCache().getAll().map(query => [query.queryKey, query.state.data])
      const cached = JSON.stringify(queries).toLowerCase()
      expect([email, password, digits].some(value => cached.includes(value))).toBe(false)
    }
    const view = render(<Flow><CacheProbe capture={capture} /><SignUpForm /></Flow>)
    submitRegistration()
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/verify"))
    checkCache()
    mocks.path = "/verify"
    view.rerender(<Flow><CacheProbe capture={capture} /><VerifyOtpForm /></Flow>)
    submitCode()
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledTimes(2))
    expect(mocks.replace.mock.calls).toEqual([["/verify"], ["/sign-in"]])
    expect(writes).not.toHaveBeenCalled()
    checkCache()
  })
})
