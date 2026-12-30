"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { getSession, signIn } from "next-auth/react"
import type { z } from "zod"

import type { signInSchema } from "@/schemas/auth.schema"

const unavailable = "We couldn’t confirm your sign-in. Please try again later."

export function useSignIn() {
  const router = useRouter()
  const busy = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const [redirecting, setRedirecting] = useState(false)

  // Keep credentials out of the query client's mutation cache and retry queue.
  async function submit({ email, password }: z.infer<typeof signInSchema>) {
    if (busy.current) return
    busy.current = true
    setError(null)
    let confirmed = false
    try {
      const result = await signIn("credentials", {
        email, password, redirect: false, callbackUrl: "/dashboard",
      })
      if (!result?.ok || result.error || !result.url) {
        setError(result?.status === 429
          ? "Too many attempts. Wait a while before trying again."
          : "Unable to sign in. Check your email and password and try again.")
        return
      }
      const destination = new URL(result.url, window.location.origin)
      if (destination.origin !== window.location.origin || destination.pathname !== "/dashboard") {
        setError(unavailable)
        return
      }
      const session = await getSession({ broadcast: false })
      if (!session?.user?.id || !(Date.parse(session.expires) > Date.now())) {
        setError(unavailable)
        return
      }
      router.replace("/dashboard")
      confirmed = true
      setRedirecting(true)
    } catch {
      setError(unavailable)
    } finally {
      busy.current = confirmed
    }
  }

  return { submit, error, redirecting }
}
