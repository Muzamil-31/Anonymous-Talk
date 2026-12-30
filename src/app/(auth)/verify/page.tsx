import Link from "next/link"
import { MailCheck } from "lucide-react"

import { VerifyOtpForm } from "@/components/auth/verify-otp-form"
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from "@/components/ui/card"

export const metadata = { title: "Verify your email · Anonymous Talk" }

export default function VerifyPage() {
  return (
    <Card className="gap-7 bg-background shadow-sm">
      <CardHeader className="justify-items-center gap-2 text-center">
        <span className="mb-2 rounded-xl border border-border bg-card p-3">
          <MailCheck aria-hidden="true" className="size-6" />
        </span>
        <h1 className="text-3xl font-semibold tracking-tight">Verify your email</h1>
        <CardDescription>
          Use the latest code in the browser where you signed up.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <VerifyOtpForm />
      </CardContent>
      <CardFooter className="flex-wrap justify-center border-t border-border pt-5 text-sm text-muted-foreground">
        Already verified?
        <Link href="/sign-in" className="rounded-sm font-medium text-foreground underline-offset-4 hover:underline">
          Sign in
        </Link>
      </CardFooter>
    </Card>
  )
}
