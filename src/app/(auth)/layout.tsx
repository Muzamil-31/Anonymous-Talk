import type { ReactNode } from "react"

import { AuthShell } from "@/components/auth/auth-shell"
import { PendingRegistrationProvider } from "@/providers/pending-registration-provider"

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <AuthShell>
      <PendingRegistrationProvider>{children}</PendingRegistrationProvider>
    </AuthShell>
  )
}
