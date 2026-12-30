"use client"

import { useEffect, useState } from "react"
import type { z } from "zod"

import { otpPolicy } from "@/constants/auth"
import { apiClient } from "@/lib/client/api-client"
import { ApiClientError } from "@/lib/client/api-error"
import type { resendOtpSchema } from "@/schemas/auth.schema"

const cooldown = otpPolicy.resendCooldownSeconds

export function useResendOtp(acceptedAt?: number) {
  const [deadline, setDeadline] = useState(() => acceptedAt === undefined ? 0 : acceptedAt + cooldown * 1000)
  const [remaining, setRemaining] = useState<number>(deadline ? cooldown : 0)

  useEffect(() => {
    if (!deadline) return
    let timer: number
    function update() {
      const milliseconds = Math.max(0, deadline - Date.now())
      setRemaining(Math.ceil(milliseconds / 1000))
      if (milliseconds > 0) timer = window.setTimeout(update, Math.min(milliseconds, 1000))
    }
    timer = window.setTimeout(update, 0)
    return () => window.clearTimeout(timer)
  }, [deadline])

  function startCooldown() {
    setDeadline(Date.now() + cooldown * 1000)
    setRemaining(cooldown)
  }

  async function resend(values: z.infer<typeof resendOtpSchema>, signal: AbortSignal) {
    if (deadline > Date.now()) return "Please wait before requesting another code."
    try {
      await apiClient.resendOtp(values, signal)
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof ApiClientError && error.status === 429) {
        // This is a local pause, not a prediction of the server's rate-limit window.
        startCooldown()
        return "Too many requests. Please wait before trying again."
      }
      return "We couldn’t process the request. Please try again later."
    }
    if (!signal.aborted) startCooldown()
  }

  return { resend, remaining }
}
