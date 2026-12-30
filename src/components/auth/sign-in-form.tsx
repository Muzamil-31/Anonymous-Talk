"use client"

import Link from "next/link"
import { zodResolver } from "@hookform/resolvers/zod"
import { ArrowRight } from "lucide-react"
import { useForm } from "react-hook-form"
import type { z } from "zod"

import { PasswordInput } from "@/components/auth/password-input"
import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { useSignIn } from "@/hooks/auth/use-sign-in"
import { signInSchema } from "@/schemas/auth.schema"

export function SignInForm() {
  const { submit, error, redirecting } = useSignIn()
  const { register, handleSubmit, resetField, formState: { errors, isSubmitting } } =
    useForm<z.infer<typeof signInSchema>>({
      resolver: zodResolver(signInSchema),
      defaultValues: { email: "", password: "" },
    })
  const busy = isSubmitting || redirecting

  return (
    <form
      method="post"
      noValidate
      aria-busy={busy}
      className="space-y-5"
      onSubmit={handleSubmit(async values => {
        await submit(values)
        resetField("password")
      })}
    >
      <Field
        label="Email address"
        type="email"
        autoComplete="username"
        placeholder="you@example.com"
        autoCapitalize="none"
        spellCheck={false}
        required
        disabled={busy}
        error={errors.email && "Enter a valid email address."}
        {...register("email")}
      />
      <div className="space-y-3">
        <Field
          label="Password"
          autoComplete="current-password"
          required
          disabled={busy}
          renderControl={props => <PasswordInput {...props} />}
          error={errors.password && "Enter a valid password."}
          {...register("password")}
        />
        <div className="text-end text-sm">
          <Link href="/forgot-password" prefetch={false} className="rounded-sm font-medium underline-offset-4 hover:underline">
            Forgot password?
          </Link>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" size="lg" disabled={busy} className="w-full">
        {busy ? <><Spinner decorative /> Signing in…</> : <>Sign in <ArrowRight aria-hidden="true" /></>}
      </Button>
    </form>
  )
}
