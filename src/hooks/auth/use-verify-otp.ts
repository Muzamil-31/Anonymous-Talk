"use client"

import { useRouter } from "next/navigation"
import type { z } from "zod"

import { apiClient } from "@/lib/client/api-client"
import { ApiClientError } from "@/lib/client/api-error"
import { usePendingRegistration } from "@/providers/pending-registration-provider"
import type { verifyOtpSchema } from "@/schemas/auth.schema"

export function useVerifyOtp() {
  const router = useRouter()
  const registration = usePendingRegistration()

  async function verify(values: z.infer<typeof verifyOtpSchema>, signal: AbortSignal) {
    try {
      await apiClient.verifyOtp(values, signal)
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof ApiClientError) {
        if (error.status === 429) return "Too many verification attempts. Wait a while before trying again."
        if (error.code === "INVALID_VERIFICATION") return error.message
      }
      return "We couldn’t confirm verification. Please try again later."
    }
    if (signal.aborted) return
    registration?.clear()
    router.replace("/sign-in")
  }

  return verify
}
