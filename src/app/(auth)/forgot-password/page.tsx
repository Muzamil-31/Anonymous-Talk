import Link from "next/link"

import { ForgotPasswordForm } from "@/components/auth/forgot-password-form"
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from "@/components/ui/card"

export const metadata = { title: "Reset your password · Anonymous Talk" }

export default function ForgotPasswordPage() {
  return (
    <Card className="gap-7 bg-background shadow-sm">
      <CardHeader className="gap-2 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">Forgot your password?</h1>
        <CardDescription>
          Enter the email for your account. If it matches, we’ll send reset instructions.
        </CardDescription>
      </CardHeader>
      <CardContent><ForgotPasswordForm /></CardContent>
      <CardFooter className="justify-center border-t border-border pt-5 text-sm text-muted-foreground">
        <Link href="/sign-in" className="rounded-sm font-medium text-foreground underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      </CardFooter>
    </Card>
  )
}
