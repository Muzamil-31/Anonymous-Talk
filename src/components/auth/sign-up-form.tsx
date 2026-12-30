"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { ArrowRight } from "lucide-react"
import { useForm, useWatch } from "react-hook-form"
import type { z } from "zod"

import { PasswordInput } from "@/components/auth/password-input"
import { UsernameAvailability } from "@/components/auth/username-availability"
import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { useCheckUsername } from "@/hooks/auth/use-check-username"
import { useSignUp } from "@/hooks/auth/use-sign-up"
import { signUpSchema } from "@/schemas/auth.schema"

export function SignUpForm() {
  const { submit, error, redirecting } = useSignUp()
  const { register, control, handleSubmit, resetField, setFocus, formState: { errors, isSubmitting } } =
    useForm<z.infer<typeof signUpSchema>>({
      resolver: zodResolver(signUpSchema),
      defaultValues: { username: "", email: "", password: "" },
    })
  const username = useWatch({ control, name: "username" })
  const availability = useCheckUsername(username)
  const taken = availability.status === "taken"
  const busy = isSubmitting || redirecting

  return (
    <form
      method="post"
      noValidate
      aria-busy={busy}
      className="space-y-5"
      onSubmit={handleSubmit(async values => {
        if (taken && values.username === availability.username) {
          setFocus("username")
          return
        }
        await submit(values)
        resetField("password")
      })}
    >
      <div className="space-y-2">
        <Field
          label="Username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          disabled={busy}
          aria-invalid={taken || undefined}
          aria-describedby="username-availability"
          description="Use 3–30 letters (a–z), numbers or underscores."
          error={errors.username && "Enter a username in the format above."}
          {...register("username")}
        />
        <UsernameAvailability {...availability} />
      </div>
      <Field
        label="Email address"
        type="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="you@example.com"
        required
        disabled={busy}
        error={errors.email && "Enter a valid email address."}
        {...register("email")}
      />
      <Field
        label="Password"
        autoComplete="new-password"
        required
        disabled={busy}
        description="Use at least 12 characters, up to 72 bytes."
        error={errors.password && "Use a valid password within these limits, including a non-space character."}
        renderControl={props => <PasswordInput {...props} />}
        {...register("password")}
      />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" size="lg" className="w-full" disabled={busy || taken}>
        {busy ? <><Spinner decorative /> Submitting…</> : <>Create account <ArrowRight aria-hidden="true" /></>}
      </Button>
    </form>
  )
}
