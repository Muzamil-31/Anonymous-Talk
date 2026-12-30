import Link from "next/link"

import { SignInForm } from "@/components/auth/sign-in-form"
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from "@/components/ui/card"

export const metadata = { title: "Sign in · Anonymous Talk" }

export default function SignInPage() {
  return (
    <Card className="gap-7 bg-background shadow-sm">
      <CardHeader className="gap-2 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">Welcome back</h1>
        <CardDescription>Sign in to your Anonymous Talk inbox.</CardDescription>
      </CardHeader>
      <CardContent>
        <SignInForm />
      </CardContent>
      <CardFooter className="flex-wrap justify-center border-t border-border pt-5 text-sm text-muted-foreground">
        New to Anonymous Talk?
        <Link href="/sign-up" className="rounded-sm font-medium text-foreground underline-offset-4 hover:underline">
          Create an account
        </Link>
      </CardFooter>
    </Card>
  )
}
