// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { UsernameAvailability } from "@/components/auth/username-availability"
import { useCheckUsername } from "@/hooks/auth/use-check-username"
import { ApiClientError } from "@/lib/client/api-error"
import { QueryProvider } from "@/providers/query-provider"

const checkUsername = vi.hoisted(() => vi.fn())
vi.mock("@/lib/client/api-client", () => ({ apiClient: { checkUsername } }))

const network = vi.fn()
const response = (available: boolean) => ({
  success: true,
  message: "Request successful.",
  data: { available },
})

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal("fetch", network.mockReset().mockRejectedValue(new Error("Unexpected network request")))
  checkUsername.mockReset().mockResolvedValue(response(true))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  expect(network).not.toHaveBeenCalled()
})

function mount(initialValue: string) {
  return renderHook((value: string) => useCheckUsername(value), {
    initialProps: initialValue,
    wrapper: QueryProvider,
  })
}

function Preview({ value }: { value: string }) {
  const availability = useCheckUsername(value)
  return <UsernameAvailability {...availability} />
}

async function advance(milliseconds: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds)
  })
}

// Keep the response under test control, even if the caller aborts the signal.
function holdFirstRequest() {
  let finish!: (available: boolean) => void
  checkUsername.mockReturnValueOnce(new Promise(resolve => {
    finish = available => resolve(response(available))
  }))
  return finish
}

function rateLimitNextRequest() {
  checkUsername.mockRejectedValueOnce(new ApiClientError(429, "RATE_LIMITED"))
}

describe("Username validation and debounce", () => {
  it("UA-01 leaves an empty username idle without a request", async () => {
    const { result } = mount("")
    await advance(1000)
    expect(result.current).toEqual({ username: "", status: "idle" })
    expect(checkUsername).not.toHaveBeenCalled()
  })

  it("UA-02 rejects invalid length and characters before requesting availability", async () => {
    const { result, rerender } = mount("ab")
    for (const value of ["ab", "two words", "name!", "a".repeat(31)]) {
      rerender(value)
      await advance(501)
      expect(result.current.status).toBe("idle")
    }
    expect(checkUsername).not.toHaveBeenCalled()
  })

  it("UA-03 shows checking without issuing a request in the first 499 ms", async () => {
    const { result } = mount("river")
    await advance(499)
    expect(result.current.status).toBe("checking")
    expect(checkUsername).not.toHaveBeenCalled()
  })

  it("UA-04 makes one request at 500 ms with an active cancellation signal", async () => {
    mount("river")
    await advance(500)
    expect(checkUsername).toHaveBeenCalledExactlyOnceWith("river", expect.any(AbortSignal))
    expect(checkUsername.mock.calls[0][1].aborted).toBe(false)
  })

  it("UA-05 restarts the debounce for rapid edits and checks only the final name", async () => {
    const { rerender } = mount("riv")
    await advance(250)
    rerender("rive")
    await advance(250)
    rerender("river")
    await advance(499)
    expect(checkUsername).not.toHaveBeenCalled()
    await advance(1)
    expect(checkUsername).toHaveBeenCalledExactlyOnceWith("river", expect.any(AbortSignal))
  })

  it("UA-06 trims whitespace and lowercases the name before lookup", async () => {
    const { result } = mount("  River_123  ")
    await advance(500)
    expect(result.current.username).toBe("river_123")
    expect(checkUsername).toHaveBeenCalledExactlyOnceWith("river_123", expect.any(AbortSignal))
  })

  it("UA-07 shows the normalized personal link and announces availability", async () => {
    render(<Preview value="River" />, { wrapper: QueryProvider })
    expect(screen.getByText("/u/river")).toBeTruthy()
    expect(screen.getByRole("status").textContent).toMatch(/Checking availability/)
    await advance(510)
    expect(screen.getByRole("status").textContent).toBe("Username available")
  })

  it("UA-08 announces a taken username through the status region", async () => {
    checkUsername.mockResolvedValueOnce(response(false))
    render(<Preview value="river" />, { wrapper: QueryProvider })
    await advance(510)
    const status = screen.getByRole("status")
    expect(status.getAttribute("aria-atomic")).toBe("true")
    expect(status.textContent).toBe("Username taken. Try another name.")
  })
})

describe("Request cancellation and stale responses", () => {
  it("UA-09 cancels the pending delay when a valid name becomes invalid", async () => {
    const { result, rerender } = mount("river")
    await advance(499)
    rerender("ri")
    await advance(1000)
    expect(checkUsername).not.toHaveBeenCalled()
    expect(result.current.status).toBe("idle")
  })

  it("UA-10 aborts an in-flight request immediately when the username changes", async () => {
    const finish = holdFirstRequest()
    const { rerender } = mount("river")
    await advance(500)
    const signal: AbortSignal = checkUsername.mock.calls[0][1]
    expect(signal.aborted).toBe(false)
    rerender("ocean")
    expect(signal.aborted).toBe(true)
    expect(checkUsername).toHaveBeenCalledTimes(1)
    finish(false)
    await advance(500)
    expect(checkUsername).toHaveBeenLastCalledWith("ocean", expect.any(AbortSignal))
  })

  it("UA-11 ignores the old result even if the API resolves after cancellation", async () => {
    const finish = holdFirstRequest()
    const { result, rerender } = mount("river")
    await advance(500)
    rerender("ocean")
    await advance(510)
    expect(checkUsername).toHaveBeenCalledTimes(2)
    expect(result.current).toEqual({ username: "ocean", status: "available" })
    finish(false)
    await advance(10)
    expect(result.current).toEqual({ username: "ocean", status: "available" })
  })

  it("UA-12 aborts the active request when its observer unmounts", async () => {
    const finish = holdFirstRequest()
    const { unmount } = mount("river")
    await advance(500)
    const signal: AbortSignal = checkUsername.mock.calls[0][1]
    expect(signal.aborted).toBe(false)
    unmount()
    expect(signal.aborted).toBe(true)
    finish(true)
    await advance(1000)
    expect(checkUsername).toHaveBeenCalledTimes(1)
  })

  it("UA-13 reports unknown availability after a network failure without retrying", async () => {
    checkUsername.mockRejectedValueOnce(new ApiClientError(0, "NETWORK_ERROR"))
    const { result } = mount("river")
    await advance(510)
    expect(result.current.status).toBe("unknown")
    await advance(60_000)
    expect(checkUsername).toHaveBeenCalledTimes(1)
    expect(result.current.status).toBe("unknown")
  })
})

describe("Username availability rate limiting", () => {
  it("UA-14 displays the cooldown notice after HTTP 429", async () => {
    rateLimitNextRequest()
    render(<Preview value="river" />, { wrapper: QueryProvider })
    await advance(500)
    expect(screen.getByRole("status").textContent).toBe("Checks are paused. Try again in a minute.")
    expect(checkUsername).toHaveBeenCalledTimes(1)
  })

  it("UA-15 blocks requests across username edits throughout the 60-second cooldown", async () => {
    rateLimitNextRequest()
    const { result, rerender } = mount("river")
    await advance(500)
    expect(result.current.status).toBe("limited")
    rerender("ocean")
    await advance(30_000)
    rerender("forest")
    await advance(29_999)
    expect(result.current).toEqual({ username: "forest", status: "limited" })
    expect(checkUsername).toHaveBeenCalledTimes(1)
  })

  it("UA-16 checks the current username only after cooldown and a fresh 500 ms debounce", async () => {
    rateLimitNextRequest()
    const { result, rerender } = mount("river")
    await advance(500)
    expect(result.current.status).toBe("limited")
    rerender("ocean")
    await advance(60_000)
    expect(result.current.status).toBe("checking")
    await advance(499)
    expect(checkUsername).toHaveBeenCalledTimes(1)
    await advance(1)
    expect(checkUsername).toHaveBeenCalledTimes(2)
    expect(checkUsername).toHaveBeenLastCalledWith("ocean", expect.any(AbortSignal))
    await advance(10)
    expect(result.current).toEqual({ username: "ocean", status: "available" })
  })
})
