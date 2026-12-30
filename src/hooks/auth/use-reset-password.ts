"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import type { z } from "zod"

import { apiClient } from "@/lib/client/api-client"
import { ApiClientError } from "@/lib/client/api-error"
import type { resetPasswordSchema } from "@/schemas/auth.schema"

export function useResetPassword() {
  const router = useRouter()
  const busy = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const [redirecting, setRedirecting] = useState(false)

  async function submit(values: z.infer<typeof resetPasswordSchema>) {
    if (busy.current) return
    busy.current = true
    setError(null)
    try {
      await apiClient.resetPassword(values)
    } catch (failure) {
      busy.current = false
      if (failure instanceof ApiClientError && failure.status === 429) {
        setError("Too many requests. Please wait a while before trying again.")
      } else if (failure instanceof ApiClientError && failure.code === "INVALID_RESET") {
        setError("This reset link is invalid or expired. Request a new password reset link.")
      } else {
        setError("We couldn’t reset your password. Please try again later.")
      }
      return
    }

    setRedirecting(true)
    router.replace("/sign-in")
  }

  return { submit, error, redirecting }
}
