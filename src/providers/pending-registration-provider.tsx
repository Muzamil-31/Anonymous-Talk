"use client"

import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import { usePathname } from "next/navigation"

import { emailSchema } from "@/schemas/user.schema"

type PendingRegistration = {
  email: string
  acceptedAt: number
}

type RegistrationContext = {
  pending: PendingRegistration | null
  remember: (email: string) => void
  clear: () => void
}

const PendingContext = createContext<RegistrationContext | null>(null)

export function usePendingRegistration() {
  return useContext(PendingContext)
}

function RegistrationState({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingRegistration | null>(null)

  useEffect(() => {
    if (!pending) return
    // Limit in-memory retention even if the registration tab stays open.
    const deadline = pending.acceptedAt + 24 * 60 * 60 * 1000
    const timer = window.setTimeout(() => setPending(null), Math.max(0, deadline - Date.now()))
    return () => window.clearTimeout(timer)
  }, [pending])

  function remember(email: string) {
    const parsed = emailSchema.safeParse(email)
    setPending(parsed.success ? { email: parsed.data, acceptedAt: Date.now() } : null)
  }

  return (
    <PendingContext.Provider value={{ pending, remember, clear: () => setPending(null) }}>
      {children}
    </PendingContext.Provider>
  )
}

export function PendingRegistrationProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  // Unmount the state when leaving the two-step registration flow.
  if (pathname !== "/sign-up" && pathname !== "/verify") return children
  return <RegistrationState>{children}</RegistrationState>
}
