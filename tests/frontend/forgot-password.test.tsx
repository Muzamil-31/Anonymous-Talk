// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ForgotPasswordForm } from "@/components/auth/forgot-password-form"
import { ApiClientError } from "@/lib/client/api-error"

const mocks = vi.hoisted(() => ({
  forgotPassword: vi.fn(),
  network: vi.fn(),
}))

vi.mock("@/lib/client/api-client", () => ({
  apiClient: { forgotPassword: mocks.forgotPassword },
}))

const email = "reader@example.test"
const accepted = { success: true, message: "Request successful.", data: null }

beforeEach(() => {
  mocks.forgotPassword.mockReset().mockResolvedValue(accepted)
  vi.stubGlobal("fetch", mocks.network.mockRejectedValue(new Error("Unexpected network request")))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  expect(mocks.network).not.toHaveBeenCalled()
})

function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <ForgotPasswordForm />
    </QueryClientProvider>
  )
  return client
}

const emailField = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Email address" })
const submitButton = () => screen.getByRole<HTMLButtonElement>("button", { name: /reset instructions|sending request/i })

describe("Forgot password form", () => {
  it("FP-01 renders an accessible email field and submit action", () => {
    mount()
    expect(emailField().type).toBe("email")
    expect(emailField().autocomplete).toBe("email")
    expect(submitButton().disabled).toBe(false)
  })

  it("FP-02 rejects an empty email without calling the API", async () => {
    mount()
    fireEvent.click(submitButton())
    await waitFor(() => expect(emailField().getAttribute("aria-invalid")).toBe("true"))
    const ids = emailField().getAttribute("aria-describedby")?.split(" ") ?? []
    expect(screen.getAllByRole("alert").some(alert => ids.includes(alert.id))).toBe(true)
    expect(mocks.forgotPassword).not.toHaveBeenCalled()
  })

  it("FP-03 rejects a malformed email without calling the API", async () => {
    mount()
    fireEvent.change(emailField(), { target: { value: "invalid" } })
    fireEvent.click(submitButton())
    await waitFor(() => expect(emailField().getAttribute("aria-invalid")).toBe("true"))
    expect(screen.getByRole("alert").textContent).toMatch(/valid email/)
    expect(mocks.forgotPassword).not.toHaveBeenCalled()
  })

  it("FP-04 submits valid email once through the centralized client", async () => {
    mount()
    fireEvent.change(emailField(), { target: { value: email.toUpperCase() } })
    fireEvent.click(submitButton())
    await waitFor(() => expect(mocks.forgotPassword).toHaveBeenCalledTimes(1))
    expect(mocks.forgotPassword).toHaveBeenCalledExactlyOnceWith({ email })
  })

  it("FP-05 shows generic acknowledgement without revealing account existence", async () => {
    mount()
    fireEvent.change(emailField(), { target: { value: email } })
    fireEvent.click(submitButton())
    const acknowledgement = await screen.findByRole("status")
    expect(acknowledgement.textContent).toMatch(/If an account matches/)
    expect(acknowledgement.textContent).not.toContain(email)
    expect(acknowledgement.textContent).not.toMatch(/account (exists|does not exist|was found)/i)
    expect(mocks.forgotPassword).toHaveBeenCalledTimes(1)
  })

  it("FP-06 shows a busy state and disables the field while submission is pending", async () => {
    let finish!: () => void
    mocks.forgotPassword.mockReturnValueOnce(new Promise(resolve => {
      finish = () => resolve(accepted)
    }))
    mount()
    fireEvent.change(emailField(), { target: { value: email } })
    fireEvent.click(submitButton())
    await waitFor(() => expect(submitButton().disabled).toBe(true))
    expect(submitButton().textContent).toMatch(/Sending request/)
    expect(emailField().disabled).toBe(true)
    await act(async () => { finish() })
    expect(await screen.findByRole("status")).toBeTruthy()
  })

  it("FP-07 prevents repeated clicks while one request is pending", async () => {
    let finish!: () => void
    mocks.forgotPassword.mockReturnValueOnce(new Promise(resolve => {
      finish = () => resolve(accepted)
    }))
    mount()
    fireEvent.change(emailField(), { target: { value: email } })
    const form = submitButton().form!
    act(() => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })
    await waitFor(() => expect(mocks.forgotPassword).toHaveBeenCalledTimes(1))
    await act(async () => { finish() })
    expect(mocks.forgotPassword).toHaveBeenCalledTimes(1)
  })

  it("FP-08 handles HTTP 429 safely and permits an explicit retry", async () => {
    mocks.forgotPassword.mockRejectedValueOnce(new ApiClientError(429, "RATE_LIMITED"))
    mount()
    fireEvent.change(emailField(), { target: { value: email } })
    fireEvent.click(submitButton())
    expect((await screen.findByRole("alert")).textContent).toMatch(/Too many requests/)
    expect(mocks.forgotPassword).toHaveBeenCalledTimes(1)
    expect(submitButton().disabled).toBe(false)
  })

  it.each([
    ["FP-09", new ApiClientError(0, "NETWORK_ERROR")],
    ["FP-10", new ApiClientError(503, "UNAVAILABLE")],
    ["FP-11", new Error("private service detail")],
  ])("%s uses safe service-failure feedback without retrying", async (_id, failure) => {
    mocks.forgotPassword.mockRejectedValueOnce(failure)
    mount()
    fireEvent.change(emailField(), { target: { value: email } })
    fireEvent.click(submitButton())
    const alert = await screen.findByRole("alert")
    expect(alert.textContent).toMatch(/couldn’t process your request/i)
    expect(alert.textContent).not.toContain("private service detail")
    expect(mocks.forgotPassword).toHaveBeenCalledTimes(1)
    expect(submitButton().disabled).toBe(false)
  })
})
