// @vitest-environment jsdom
import type { ReactElement } from "react"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { useQueryClient, type QueryClient } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { SignInForm } from "@/components/auth/sign-in-form"
import { SignUpForm } from "@/components/auth/sign-up-form"
import { ApiClientError } from "@/lib/client/api-error"
import { QueryProvider } from "@/providers/query-provider"

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  session: vi.fn(),
  signUp: vi.fn(),
  checkUsername: vi.fn(),
  replace: vi.fn(),
  info: vi.fn(),
  fetch: vi.fn(),
}))

vi.mock("next-auth/react", () => ({ signIn: mocks.signIn, getSession: mocks.session }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace }) }))
vi.mock("@/lib/client/api-client", () => ({
  apiClient: { signUp: mocks.signUp, checkUsername: mocks.checkUsername },
}))
vi.mock("@/components/ui/sonner", () => ({ notify: { info: mocks.info } }))

const email = "Sample@Example.com"
const username = "Sample_User"
const password = "x".repeat(16)
const signedIn = { ok: true, status: 200, error: null, url: "/dashboard" }
const accepted = { success: true, message: "Request successful.", data: null }
const session = (offset: number) => ({
  user: { id: "a".repeat(24) }, expires: new Date(Date.now() + offset).toISOString(),
})

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset()
  vi.stubGlobal("fetch", mocks.fetch.mockRejectedValue(new Error("Unexpected network request")))
  mocks.signIn.mockResolvedValue(signedIn)
  mocks.session.mockResolvedValue(session(60_000))
  mocks.signUp.mockResolvedValue(accepted)
  mocks.checkUsername.mockResolvedValue({ success: true, data: { available: true } })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  expect(mocks.fetch).not.toHaveBeenCalled()
})

function mount(form: ReactElement) {
  let client!: QueryClient
  function CaptureClient() {
    client = useQueryClient()
    return null
  }
  render(<QueryProvider><CaptureClient />{form}</QueryProvider>)
  return client
}

const emailField = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Email address" })
const nameField = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Username" })
const passwordField = () => screen.getByLabelText<HTMLInputElement>(/^Password/, { selector: "input" })
const submitButton = () => screen.getByRole<HTMLButtonElement>("button", { name: /^(Sign in|Create account)$/ })

function fillCredentials() {
  fireEvent.change(emailField(), { target: { value: email } })
  fireEvent.change(passwordField(), { target: { value: password } })
}

function fillRegistration() {
  fireEvent.change(nameField(), { target: { value: username } })
  fillCredentials()
}

async function expectInvalid(input: HTMLInputElement) {
  await waitFor(() => expect(input.getAttribute("aria-invalid")).toBe("true"))
  const ids = input.getAttribute("aria-describedby")?.split(" ") ?? []
  expect(screen.getAllByRole("alert").some(alert => ids.includes(alert.id))).toBe(true)
}

function expectNoCredentialsCached(client: QueryClient) {
  expect(client.getMutationCache().getAll()).toHaveLength(0)
  const keys = JSON.stringify(client.getQueryCache().getAll().map(query => query.queryKey))
  expect(keys.includes(password)).toBe(false)
  expect(keys.toLowerCase().includes(email.toLowerCase())).toBe(false)
}

describe("Sign-in form and useSignIn", () => {
  it("SI-01 renders labeled credentials, submission and recovery navigation", () => {
    mount(<SignInForm />)
    expect(emailField().type).toBe("email")
    expect(passwordField().type).toBe("password")
    expect(passwordField().autocomplete).toBe("current-password")
    expect(submitButton().disabled).toBe(false)
    expect(screen.getByRole("link", { name: "Forgot password?" }).getAttribute("href")).toBe("/forgot-password")
  })

  it("SI-02 rejects empty credentials before authentication", async () => {
    mount(<SignInForm />)
    fireEvent.click(submitButton())
    await expectInvalid(emailField())
    await expectInvalid(passwordField())
    expect(mocks.signIn).not.toHaveBeenCalled()
  })

  it("SI-03 associates a malformed email with its validation message", async () => {
    mount(<SignInForm />)
    fillCredentials()
    fireEvent.change(emailField(), { target: { value: "invalid" } })
    fireEvent.click(submitButton())
    await expectInvalid(emailField())
    expect(mocks.signIn).not.toHaveBeenCalled()
  })

  it("SI-04 sends normalized credentials once with NextAuth redirects disabled", async () => {
    const client = mount(<SignInForm />)
    fillCredentials()
    fireEvent.click(submitButton())
    await waitFor(() => expect(mocks.signIn).toHaveBeenCalledTimes(1))
    const [provider, options] = mocks.signIn.mock.calls[0]
    expect(provider).toBe("credentials")
    expect(options.email).toBe(email.toLowerCase())
    expect(options.password === password).toBe(true)
    expect(options.redirect).toBe(false)
    expect(options.callbackUrl).toBe("/dashboard")
    expectNoCredentialsCached(client)
  })

  it("SI-05 waits for a confirmed current session before replacing the route", async () => {
    let finish!: (value: ReturnType<typeof session>) => void
    mocks.session.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    mount(<SignInForm />)
    fillCredentials()
    fireEvent.click(submitButton())
    await waitFor(() => expect(mocks.session).toHaveBeenCalledWith({ broadcast: false }))
    expect(mocks.replace).not.toHaveBeenCalled()
    await act(async () => { finish(session(60_000)) })
    expect(mocks.replace).toHaveBeenCalledExactlyOnceWith("/dashboard")
  })

  it("SI-06 rejects a credentials error even when the response status is successful", async () => {
    mocks.signIn.mockResolvedValueOnce({ ...signedIn, error: "CredentialsSignin" })
    mount(<SignInForm />)
    fillCredentials()
    fireEvent.click(submitButton())
    const alert = await screen.findByRole("alert")
    expect(alert.textContent).toMatch(/Unable to sign in/)
    expect(alert.textContent).not.toContain("CredentialsSignin")
    expect(mocks.session).not.toHaveBeenCalled()
    expect(mocks.replace).not.toHaveBeenCalled()
  })

  it.each([
    ["SI-07", "missing", null],
    ["SI-08", "expired", session(-60_000)],
  ] as const)("%s refuses navigation for a %s session", async (_id, _reason, value) => {
    mocks.session.mockResolvedValueOnce(value)
    mount(<SignInForm />)
    fillCredentials()
    fireEvent.click(submitButton())
    expect((await screen.findByRole("alert")).textContent).toMatch(/confirm your sign-in/)
    expect(mocks.session).toHaveBeenCalledTimes(1)
    expect(mocks.replace).not.toHaveBeenCalled()
  })

  it("SI-09 rejects external origins and unexpected local callback paths", async () => {
    mount(<SignInForm />)
    for (const url of ["https://unexpected.example/dashboard", "/other"]) {
      mocks.signIn.mockResolvedValueOnce({ ...signedIn, url })
      fillCredentials()
      fireEvent.click(submitButton())
      await waitFor(() => expect(passwordField().value.length).toBe(0))
      expect(screen.getByRole("alert").textContent).toMatch(/confirm your sign-in/)
    }
    expect(mocks.signIn).toHaveBeenCalledTimes(2)
    expect(mocks.session).not.toHaveBeenCalled()
    expect(mocks.replace).not.toHaveBeenCalled()
  })

  it("SI-10 hides authentication exceptions and stays on the form", async () => {
    mocks.signIn.mockRejectedValueOnce(new Error("internal provider failure"))
    mount(<SignInForm />)
    fillCredentials()
    fireEvent.click(submitButton())
    expect((await screen.findByRole("alert")).textContent).toMatch(/try again later/i)
    expect(document.body.textContent).not.toContain("internal provider failure")
    expect(mocks.replace).not.toHaveBeenCalled()
  })

  it("SI-11 shows a rate-limit message without retrying authentication", async () => {
    mocks.signIn.mockResolvedValueOnce({ ok: false, status: 429, url: null })
    mount(<SignInForm />)
    fillCredentials()
    fireEvent.click(submitButton())
    expect((await screen.findByRole("alert")).textContent).toMatch(/Too many attempts/)
    expect(mocks.signIn).toHaveBeenCalledTimes(1)
    expect(mocks.replace).not.toHaveBeenCalled()
  })

  it("SI-12 clears the password after failure and permits a manual retry", async () => {
    mocks.signIn.mockResolvedValueOnce({ ok: false, status: 401 })
    mount(<SignInForm />)
    fillCredentials()
    fireEvent.click(submitButton())
    await screen.findByRole("alert")
    expect(passwordField().value.length).toBe(0)
    expect(submitButton().disabled).toBe(false)
    fireEvent.change(passwordField(), { target: { value: password } })
    fireEvent.click(submitButton())
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/dashboard"))
    expect(mocks.signIn).toHaveBeenCalledTimes(2)
  })
})

describe("Registration form and useSignUp", () => {
  it("SU-01 renders labeled registration controls and a personal link preview", () => {
    mount(<SignUpForm />)
    expect(nameField().required).toBe(true)
    expect(emailField().type).toBe("email")
    expect(passwordField().autocomplete).toBe("new-password")
    expect(submitButton().disabled).toBe(false)
    expect(screen.getByText("/u/your_username")).toBeTruthy()
  })

  it("SU-02 rejects empty registration fields", async () => {
    mount(<SignUpForm />)
    fireEvent.click(submitButton())
    await expectInvalid(nameField())
    await expectInvalid(emailField())
    await expectInvalid(passwordField())
    expect(mocks.signUp).not.toHaveBeenCalled()
  })

  it("SU-03 rejects malformed usernames without a lookup or registration", async () => {
    mount(<SignUpForm />)
    fillCredentials()
    fireEvent.change(nameField(), { target: { value: "invalid name" } })
    fireEvent.click(submitButton())
    await expectInvalid(nameField())
    expect(mocks.checkUsername).not.toHaveBeenCalled()
    expect(mocks.signUp).not.toHaveBeenCalled()
  })

  it("SU-04 rejects malformed registration email", async () => {
    mount(<SignUpForm />)
    fillRegistration()
    fireEvent.change(emailField(), { target: { value: "invalid" } })
    fireEvent.click(submitButton())
    await expectInvalid(emailField())
    expect(mocks.signUp).not.toHaveBeenCalled()
  })

  it("SU-05 enforces the shared minimum password length", async () => {
    mount(<SignUpForm />)
    fillRegistration()
    fireEvent.change(passwordField(), { target: { value: password.slice(0, 11) } })
    fireEvent.click(submitButton())
    await expectInvalid(passwordField())
    expect(mocks.signUp).not.toHaveBeenCalled()
  })

  it("SU-06 submits normalized values once through the API client without caching credentials", async () => {
    const client = mount(<SignUpForm />)
    fillRegistration()
    fireEvent.click(submitButton())
    await waitFor(() => expect(mocks.signUp).toHaveBeenCalledTimes(1))
    const [body] = mocks.signUp.mock.calls[0]
    expect(body.username).toBe(username.toLowerCase())
    expect(body.email).toBe(email.toLowerCase())
    expect(body.password === password).toBe(true)
    expectNoCredentialsCached(client)
  })

  it("SU-07 uses a generic notification and a clean verification URL after acceptance", async () => {
    mount(<SignUpForm />)
    fillRegistration()
    fireEvent.click(submitButton())
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledExactlyOnceWith("/verify"))
    expect(mocks.info).toHaveBeenCalledExactlyOnceWith()
    expect(passwordField().value.length).toBe(0)
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("SU-08 prevents both button and form submission for an explicitly taken username", async () => {
    mocks.checkUsername.mockResolvedValueOnce({ success: true, data: { available: false } })
    mount(<SignUpForm />)
    fillRegistration()
    await screen.findByText(/Username taken/, {}, { timeout: 2000 })
    expect(submitButton().disabled).toBe(true)
    expect(nameField().getAttribute("aria-invalid")).toBe("true")
    await act(async () => { fireEvent.submit(submitButton().form!) })
    expect(mocks.signUp).not.toHaveBeenCalled()
    expect(mocks.replace).not.toHaveBeenCalled()
  })

  it("SU-09 conceals account-specific failures and allows another submission", async () => {
    mocks.signUp.mockRejectedValueOnce(new Error("Email already registered"))
    mount(<SignUpForm />)
    fillRegistration()
    fireEvent.click(submitButton())
    expect((await screen.findByRole("alert")).textContent).toMatch(/process your request/)
    expect(document.body.textContent).not.toContain("Email already registered")
    expect(passwordField().value.length).toBe(0)
    expect(submitButton().disabled).toBe(false)
    expect(mocks.info).not.toHaveBeenCalled()
    expect(mocks.replace).not.toHaveBeenCalled()
  })

  it("SU-10 reports HTTP 429 without automatic registration retries", async () => {
    mocks.signUp.mockRejectedValueOnce(new ApiClientError(429, "RATE_LIMITED"))
    mount(<SignUpForm />)
    fillRegistration()
    fireEvent.click(submitButton())
    expect((await screen.findByRole("alert")).textContent).toMatch(/Too many requests/)
    expect(mocks.signUp).toHaveBeenCalledTimes(1)
    expect(mocks.replace).not.toHaveBeenCalled()
  })
})

describe("Pending submissions", () => {
  it.each([
    ["DS-01", "sign-in", "Signing in", "/dashboard"],
    ["DS-02", "registration", "Submitting", "/verify"],
  ] as const)("%s blocks repeated %s clicks until completion", async (_id, kind, label, destination) => {
    const login = kind === "sign-in"
    const request = login ? mocks.signIn : mocks.signUp
    let finish!: () => void
    request.mockReturnValueOnce(new Promise(resolve => {
      finish = () => resolve(login ? signedIn : accepted)
    }))
    const client = mount(login ? <SignInForm /> : <SignUpForm />)
    if (login) fillCredentials()
    else fillRegistration()
    const button = submitButton()
    fireEvent.click(button)
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1))
    expect(button.form?.getAttribute("aria-busy")).toBe("true")
    expect(button.textContent).toContain(label)
    expect(button.disabled).toBe(true)
    expect(emailField().disabled).toBe(true)
    expect(passwordField().disabled).toBe(true)
    if (!login) expect(nameField().disabled).toBe(true)
    fireEvent.click(button)
    expect(request).toHaveBeenCalledTimes(1)
    expect(mocks.replace).not.toHaveBeenCalled()
    expectNoCredentialsCached(client)
    await act(async () => { finish() })
    expect(mocks.replace).toHaveBeenCalledExactlyOnceWith(destination)
    expect(request).toHaveBeenCalledTimes(1)
  })
})
