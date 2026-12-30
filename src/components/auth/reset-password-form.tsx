"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useForm } from "react-hook-form"
import type { z } from "zod"

import { PasswordInput } from "@/components/auth/password-input"
import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { useResetPassword } from "@/hooks/auth/use-reset-password"
import { resetPasswordSchema } from "@/schemas/auth.schema"

const confirmationSchema = resetPasswordSchema.shape.newPassword

type Values = z.infer<typeof resetPasswordSchema> & { confirmPassword: string }

export function ResetPasswordForm() {
  const { submit, error, redirecting } = useResetPassword()
  const [token, setToken] = useState<string | null>(null)
  const [tokenReady, setTokenReady] = useState(false)
  const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } =
    useForm<Values>({
      defaultValues: { token: "", newPassword: "", confirmPassword: "" },
    })
  const busy = isSubmitting || redirecting || !tokenReady

  useEffect(() => {
    const fragment = window.location.hash
    const params = new URLSearchParams(fragment.startsWith("#") ? fragment.slice(1) : fragment)
    const candidate = params.get("token")

    // Remove the credential-bearing fragment before updating React state.
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + window.location.search,
    )
    const safeToken = candidate && /^[a-f0-9]{64}$/.test(candidate) ? candidate : null
    queueMicrotask(() => {
      setToken(safeToken)
      setTokenReady(true)
    })
  }, [])

  async function onSubmit(values: Values) {
    if (!token) return
    if (values.newPassword !== values.confirmPassword) {
      setError("confirmPassword", { message: "Passwords do not match." })
      return
    }

    await submit({ token, newPassword: values.newPassword })
    reset({ token: "", newPassword: "", confirmPassword: "" })
  }

  if (!tokenReady) {
    return (
      <p role="status" className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Spinner decorative /> Preparing password reset…
      </p>
    )
  }

  if (!token) {
    return (
      <div className="space-y-4">
        <p role="alert" className="text-sm leading-6 text-destructive">
          This reset link is missing or invalid. Request a new password reset link.
        </p>
        <Button asChild className="w-full">
          <Link href="/forgot-password">Request a new reset link</Link>
        </Button>
      </div>
    )
  }

  return (
    <form
      method="post"
      noValidate
      aria-busy={busy}
      className="space-y-5"
      onSubmit={handleSubmit(onSubmit)}
    >
      <Field
        label="New password"
        autoComplete="new-password"
        required
        disabled={busy}
        description="Use at least 12 characters, up to 72 bytes."
        error={errors.newPassword && "Use a valid password within these limits, including a non-space character."}
        renderControl={props => <PasswordInput {...props} />}
        {...register("newPassword", {
          validate: value => confirmationSchema.safeParse(value).success ||
            "Use a valid password within these limits, including a non-space character.",
        })}
      />
      <Field
        label="Confirm new password"
        autoComplete="new-password"
        required
        disabled={busy}
        error={errors.confirmPassword?.message}
        renderControl={props => <PasswordInput {...props} />}
        {...register("confirmPassword", {
          validate: value => value === "" || confirmationSchema.safeParse(value).success ||
            "Enter a valid password within the stated limits.",
        })}
      />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" size="lg" disabled={busy} className="w-full">
        {busy ? <><Spinner decorative /> Resetting password…</> : "Reset password"}
      </Button>
    </form>
  )
}
