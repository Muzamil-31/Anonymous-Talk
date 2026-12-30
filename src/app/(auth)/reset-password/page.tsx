import Link from "next/link"

import { ResetPasswordForm } from "@/components/auth/reset-password-form"
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from "@/components/ui/card"

export const metadata = { title: "Choose a new password · Anonymous Talk" }

export default function ResetPasswordPage() {
  return (
    <Card className="gap-7 bg-background shadow-sm">
      <CardHeader className="gap-2 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">Choose a new password</h1>
        <CardDescription>Reset links are single-use and expire after 15 minutes.</CardDescription>
      </CardHeader>
      <CardContent><ResetPasswordForm /></CardContent>
      <CardFooter className="justify-center border-t border-border pt-5 text-sm text-muted-foreground">
        <Link href="/sign-in" className="rounded-sm font-medium text-foreground underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      </CardFooter>
    </Card>
  )
}
