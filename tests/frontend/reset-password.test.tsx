// @vitest-environment jsdom
import { act } from "react"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ResetPasswordForm } from "@/components/auth/reset-password-form"
import { ApiClientError } from "@/lib/client/api-error"

const mocks = vi.hoisted(() => ({
  resetPassword: vi.fn(),
  replace: vi.fn(),
  network: vi.fn(),
}))

vi.mock("@/lib/client/api-client", () => ({
  apiClient: { resetPassword: mocks.resetPassword },
}))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace }),
}))

const token = "a".repeat(64)
const password = "x".repeat(16)
const accepted = { success: true, message: "Request successful.", data: null }
const storageWrites: string[] = []

beforeEach(() => {
  mocks.resetPassword.mockReset().mockResolvedValue(accepted)
  mocks.replace.mockReset()
  mocks.network.mockReset().mockRejectedValue(new Error("Unexpected network request"))
  storageWrites.length = 0
  vi.stubGlobal("fetch", mocks.network)
  vi.spyOn(Storage.prototype, "setItem").mockImplementation((key, value) => {
    storageWrites.push(key, value)
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  expect(mocks.network).not.toHaveBeenCalled()
})

async function mount(fragment: string) {
  window.history.replaceState({}, "", "/reset-password" + fragment)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  let view!: ReturnType<typeof render>
  await act(async () => {
    view = render(<ResetPasswordForm />)
    await new Promise<void>(resolve => queueMicrotask(resolve))
  })
  return { ...view, client }
}

const passwordField = (name: RegExp) => screen.getByLabelText<HTMLInputElement>(name, { selector: "input" })
const submitButton = () => screen.getByRole<HTMLButtonElement>("button", { name: /reset password|resetting password/i })

function fillPasswords(first = password, confirmation = password) {
  fireEvent.change(passwordField(/^New password/), { target: { value: first } })
  fireEvent.change(passwordField(/^Confirm new password/), { target: { value: confirmation } })
}

describe("Reset password token handling", () => {
  it("RP-01 displays recovery guidance for a missing token", async () => {
    await mount("")
    expect(await screen.findByRole("alert")).toBeTruthy()
    expect(screen.getByRole("link", { name: "Request a new reset link" }).getAttribute("href"))
      .toBe("/forgot-password")
    expect(mocks.resetPassword).not.toHaveBeenCalled()
  })

  it.each(["not-a-token", "token=ABC", "token=" + "a".repeat(63), "token=" + "a".repeat(65)])(
    "RP-02 rejects malformed token fragments and removes them from the address bar",
    async fragment => {
      await mount("#" + fragment)
      expect(await screen.findByRole("alert")).toBeTruthy()
      expect(window.location.hash).toBe("")
      expect(mocks.resetPassword).not.toHaveBeenCalled()
    }
  )

  it("RP-03 extracts one valid token and immediately removes the fragment", async () => {
    await mount("#token=" + token)
    await screen.findByLabelText<HTMLInputElement>(/^New password/, { selector: "input" })
    expect(window.location.pathname).toBe("/reset-password")
    expect(window.location.hash).toBe("")
    expect(mocks.resetPassword).not.toHaveBeenCalled()
  })

  it("RP-04 removes the entire fragment even when extra fragment fields are present", async () => {
    await mount("#token=" + token + "&other=sample")
    await screen.findByLabelText<HTMLInputElement>(/^New password/, { selector: "input" })
    expect(window.location.hash).toBe("")
    expect(window.location.href).not.toContain(token)
  })
})

describe("Reset password validation and submission", () => {
  beforeEach(async () => {
    await mount("#token=" + token)
    await screen.findByLabelText<HTMLInputElement>(/^New password/, { selector: "input" })
    await screen.findByLabelText<HTMLInputElement>(/^Confirm new password/, { selector: "input" })
  })

  it("RP-05 rejects an empty new password using accessible validation", async () => {
    fireEvent.click(submitButton())
    await waitFor(() => expect(passwordField(/^New password/).getAttribute("aria-invalid")).toBe("true"))
    expect(mocks.resetPassword).not.toHaveBeenCalled()
  })

  it("RP-06 rejects a password below the shared minimum length", async () => {
    fillPasswords(password.slice(0, 11), password.slice(0, 11))
    fireEvent.click(submitButton())
    await waitFor(() => expect(passwordField(/^New password/).getAttribute("aria-invalid")).toBe("true"))
    expect(mocks.resetPassword).not.toHaveBeenCalled()
  })

  it("RP-07 rejects a password with only whitespace", async () => {
    const spaces = " ".repeat(12)
    fillPasswords(spaces, spaces)
    fireEvent.click(submitButton())
    await waitFor(() => expect(passwordField(/^New password/).getAttribute("aria-invalid")).toBe("true"))
    expect(mocks.resetPassword).not.toHaveBeenCalled()
  })

  it("RP-08 enforces the shared 72-byte password limit", async () => {
    const tooLong = "é".repeat(37)
    fillPasswords(tooLong, tooLong)
    fireEvent.click(submitButton())
    await waitFor(() => expect(passwordField(/^New password/).getAttribute("aria-invalid")).toBe("true"))
    expect(mocks.resetPassword).not.toHaveBeenCalled()
  })

  it("RP-09 rejects a confirmation mismatch without calling the API", async () => {
    fillPasswords(password, password + "y")
    fireEvent.click(submitButton())
    expect((await screen.findByRole("alert")).textContent).toMatch(/Passwords do not match/)
    expect(mocks.resetPassword).not.toHaveBeenCalled()
  })

  it("RP-10 sends exactly token and newPassword, excluding confirmation", async () => {
    fillPasswords()
    fireEvent.click(submitButton())
    await waitFor(() => expect(mocks.resetPassword).toHaveBeenCalledTimes(1))
    const [body] = mocks.resetPassword.mock.calls[0]
    expect(Object.keys(body).sort()).toEqual(["newPassword", "token"])
    expect(body.token).toBe(token)
    expect(body.newPassword === password).toBe(true)
  })

  it("RP-11 navigates to sign-in after success and clears both password fields", async () => {
    fillPasswords()
    fireEvent.click(submitButton())
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledExactlyOnceWith("/sign-in"))
    expect(passwordField(/^New password/).value).toBe("")
    expect(passwordField(/^Confirm new password/).value).toBe("")
  })

  it("RP-12 reports invalid or expired tokens with safe recovery guidance", async () => {
    mocks.resetPassword.mockRejectedValueOnce(new ApiClientError(422, "INVALID_RESET"))
    fillPasswords()
    fireEvent.click(submitButton())
    expect((await screen.findByRole("alert")).textContent).toMatch(/invalid or expired/)
    expect(mocks.replace).not.toHaveBeenCalled()
    expect(submitButton().disabled).toBe(false)
  })

  it("RP-13 reports HTTP 429 without retrying", async () => {
    mocks.resetPassword.mockRejectedValueOnce(new ApiClientError(429, "RATE_LIMITED"))
    fillPasswords()
    fireEvent.click(submitButton())
    expect((await screen.findByRole("alert")).textContent).toMatch(/Too many requests/)
    expect(mocks.resetPassword).toHaveBeenCalledTimes(1)
    expect(mocks.replace).not.toHaveBeenCalled()
  })

  it.each([
    ["RP-14", new ApiClientError(0, "NETWORK_ERROR")],
    ["RP-15", new ApiClientError(503, "UNAVAILABLE")],
    ["RP-16", new Error("private reset service detail")],
  ])("%s gives safe network and service failure feedback", async (_id, failure) => {
    mocks.resetPassword.mockRejectedValueOnce(failure)
    fillPasswords()
    fireEvent.click(submitButton())
    const alert = await screen.findByRole("alert")
    expect(alert.textContent).toMatch(/couldn’t reset your password/i)
    expect(alert.textContent).not.toContain("private reset service detail")
    expect(mocks.resetPassword).toHaveBeenCalledTimes(1)
    expect(mocks.replace).not.toHaveBeenCalled()
  })
})

describe("Reset password loading and sensitive data handling", () => {
  beforeEach(async () => {
    await mount("#token=" + token)
    await screen.findByLabelText<HTMLInputElement>(/^New password/, { selector: "input" })
    await screen.findByLabelText<HTMLInputElement>(/^Confirm new password/, { selector: "input" })
  })

  it("RP-17 disables submission while the reset request is pending", async () => {
    let finish!: () => void
    mocks.resetPassword.mockReturnValueOnce(new Promise(resolve => {
      finish = () => resolve(accepted)
    }))
    fillPasswords()
    fireEvent.click(submitButton())
    await waitFor(() => expect(submitButton().disabled).toBe(true))
    expect(submitButton().textContent).toMatch(/Resetting password/)
    expect(passwordField(/^New password/).disabled).toBe(true)
    expect(passwordField(/^Confirm new password/).disabled).toBe(true)
    await act(async () => { finish() })
  })

  it("RP-18 prevents duplicate submissions while a request is pending", async () => {
    let finish!: () => void
    mocks.resetPassword.mockReturnValueOnce(new Promise(resolve => {
      finish = () => resolve(accepted)
    }))
    fillPasswords()
    const form = submitButton().form!
    act(() => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })
    await waitFor(() => expect(mocks.resetPassword).toHaveBeenCalledTimes(1))
    await act(async () => { finish() })
    expect(mocks.replace).toHaveBeenCalledExactlyOnceWith("/sign-in")
  })

  it("RP-19 keeps token and password out of storage, URLs and query keys", async () => {
    const client = new QueryClient()
    fillPasswords()
    fireEvent.click(submitButton())
    await waitFor(() => expect(mocks.resetPassword).toHaveBeenCalledTimes(1))
    const browserData = JSON.stringify({
      href: window.location.href,
      localStorage: Object.keys(window.localStorage),
      sessionStorage: Object.keys(window.sessionStorage),
      queries: client.getQueryCache().getAll().map(query => query.queryKey),
    })
    expect(browserData).not.toContain(token)
    expect(browserData).not.toContain(password)
    expect(storageWrites).toHaveLength(0)
    expect(mocks.network).not.toHaveBeenCalled()
  })

  it("RP-20 clears password values after an accepted reset", async () => {
    fillPasswords()
    fireEvent.click(submitButton())
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/sign-in"))
    expect(passwordField(/^New password/).value).toBe("")
    expect(passwordField(/^Confirm new password/).value).toBe("")
    expect(mocks.resetPassword).toHaveBeenCalledTimes(1)
  })
})
