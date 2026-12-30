import Link from "next/link"

import { SignUpForm } from "@/components/auth/sign-up-form"
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from "@/components/ui/card"

export const metadata = { title: "Create an account · Anonymous Talk" }

export default function SignUpPage() {
  return (
    <Card className="gap-7 bg-background shadow-sm">
      <CardHeader className="gap-2 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">Create your account</h1>
        <CardDescription>Choose a personal link for anonymous feedback.</CardDescription>
      </CardHeader>
      <CardContent>
        <SignUpForm />
      </CardContent>
      <CardFooter className="flex-wrap justify-center border-t border-border pt-5 text-sm text-muted-foreground">
        Already have an account?
        <Link href="/sign-in" className="rounded-sm font-medium text-foreground underline-offset-4 hover:underline">
          Sign in
        </Link>
      </CardFooter>
    </Card>
  )
}
