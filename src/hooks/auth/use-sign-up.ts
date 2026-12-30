"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import type { z } from "zod"

import { notify } from "@/components/ui/sonner"
import { apiClient } from "@/lib/client/api-client"
import { ApiClientError } from "@/lib/client/api-error"
import { usePendingRegistration } from "@/providers/pending-registration-provider"
import type { signUpSchema } from "@/schemas/auth.schema"

export function useSignUp() {
  const router = useRouter()
  const registration = usePendingRegistration()
  const busy = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const [redirecting, setRedirecting] = useState(false)

  async function submit(values: z.infer<typeof signUpSchema>) {
    if (busy.current) return
    busy.current = true
    setError(null)
    try {
      // One request per submission. The client checks the 202 response and null payload.
      await apiClient.signUp(values)
    } catch (failure) {
      busy.current = false
      setError(failure instanceof ApiClientError && failure.status === 429
        ? "Too many requests. Wait a while before trying again."
        : "We couldn’t process your request. Please try again later.")
      return
    }
    registration?.remember(values.email)
    setRedirecting(true)
    notify.info()
    router.replace("/verify")
  }

  return { submit, error, redirecting }
}
