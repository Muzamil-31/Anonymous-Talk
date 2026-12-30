"use client"

import { useRef, useState } from "react"
import type { z } from "zod"

import { apiClient } from "@/lib/client/api-client"
import { ApiClientError } from "@/lib/client/api-error"
import type { forgotPasswordSchema } from "@/schemas/auth.schema"

export function useForgotPassword() {
  const busy = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)

  async function submit(values: z.infer<typeof forgotPasswordSchema>) {
    if (busy.current) return
    busy.current = true
    setError(null)
    setSubmitted(false)
    try {
      await apiClient.forgotPassword(values)
      setSubmitted(true)
    } catch (failure) {
      if (failure instanceof ApiClientError && failure.status === 429) {
        setError("Too many requests. Please wait a while before trying again.")
      } else {
        setError("We couldn’t process your request. Please try again later.")
      }
    } finally {
      busy.current = false
    }
  }

  return { submit, error, submitted }
}
