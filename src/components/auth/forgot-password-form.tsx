"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import type { z } from "zod"

import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { useForgotPassword } from "@/hooks/auth/use-forgot-password"
import { forgotPasswordSchema } from "@/schemas/auth.schema"

export function ForgotPasswordForm() {
  const { submit, error, submitted } = useForgotPassword()
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } =
    useForm<z.infer<typeof forgotPasswordSchema>>({
      resolver: zodResolver(forgotPasswordSchema),
      defaultValues: { email: "" },
    })

  return (
    <form
      method="post"
      noValidate
      aria-busy={isSubmitting}
      className="space-y-5"
      onSubmit={handleSubmit(async values => {
        await submit(values)
        reset({ email: "" })
      })}
    >
      {submitted ? (
        <p role="status" className="rounded-md border border-border bg-muted/50 p-3 text-sm leading-6">
          If an account matches that email, reset instructions will arrive shortly.
        </p>
      ) : (
        <>
          <Field
            label="Email address"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="you@example.com"
            required
            disabled={isSubmitting}
            error={errors.email && "Enter a valid email address."}
            {...register("email")}
          />
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
            {isSubmitting ? "Sending request…" : "Send reset instructions"}
          </Button>
        </>
      )}
    </form>
  )
}
