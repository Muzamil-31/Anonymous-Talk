"use client"

import { useEffect, useState } from "react"
import { useQuery } from "@tanstack/react-query"

import { apiClient } from "@/lib/client/api-client"
import { ApiClientError } from "@/lib/client/api-error"
import { usernameSchema } from "@/schemas/user.schema"

function waitForTyping(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    function cancel() {
      window.clearTimeout(timer)
      reject(new DOMException("Request cancelled.", "AbortError"))
    }
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", cancel)
      resolve()
    }, 500)
    if (signal.aborted) cancel()
    else signal.addEventListener("abort", cancel, { once: true })
  })
}

export function useCheckUsername(value: string) {
  const parsed = usernameSchema.safeParse(value)
  const username = parsed.success ? parsed.data : ""
  const [limited, setLimited] = useState(false)

  useEffect(() => {
    if (!limited) return
    const timer = window.setTimeout(() => setLimited(false), 60_000)
    return () => window.clearTimeout(timer)
  }, [limited])

  // Changing the key cancels both the delay and any in-flight request.
  const check = useQuery({
    queryKey: ["public", "username-availability", username],
    enabled: !!username && !limited,
    queryFn: async ({ signal }) => {
      await waitForTyping(signal)
      try {
        const response = await apiClient.checkUsername(username, signal)
        return response.data.available
      } catch (error) {
        if (!signal.aborted && error instanceof ApiClientError && error.status === 429) {
          setLimited(true)
        }
        throw error
      }
    },
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: 10_000,
    gcTime: 30_000,
  })

  if (!username) return { username, status: "idle" } as const
  if (limited) return { username, status: "limited" } as const
  if (check.isFetching) return { username, status: "checking" } as const
  if (check.isError || check.data === undefined) return { username, status: "unknown" } as const
  return { username, status: check.data ? "available" : "taken" } as const
}
