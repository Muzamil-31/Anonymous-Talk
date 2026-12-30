"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useForm } from "react-hook-form"
import type { z } from "zod"

import { OTPInput } from "@/components/auth/otp-input"
import { ResendOtp } from "@/components/auth/resend-otp"
import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { notify } from "@/components/ui/sonner"
import { Spinner } from "@/components/ui/spinner"
import { otpPolicy } from "@/constants/auth"
import { useResendOtp } from "@/hooks/auth/use-resend-otp"
import { useVerifyOtp } from "@/hooks/auth/use-verify-otp"
import { usePendingRegistration } from "@/providers/pending-registration-provider"
import { resendOtpSchema, verifyOtpSchema } from "@/schemas/auth.schema"

type Values = z.infer<typeof verifyOtpSchema>
type Action = "verify" | "resend"

function maskEmail(email: string) {
  const [local, domain] = email.split("@")
  return `${local.slice(0, 1)}•••@${domain.slice(0, 1)}•••`
}

export function VerifyOtpForm() {
  const registration = usePendingRegistration()
  const pending = registration?.pending
  const verify = useVerifyOtp()
  const { remaining, resend } = useResendOtp(pending?.acceptedAt)
  const { register, getValues, resetField, setFocus, setError, clearErrors, formState: { errors } } =
    useForm<Values>({ defaultValues: { email: "", otp: "" } })
  const request = useRef<AbortController | null>(null)
  const nextFocus = useRef<keyof Values | null>(null)
  const [action, setAction] = useState<Action | null>(null)
  const [verified, setVerified] = useState(false)
  const [acknowledged, setAcknowledged] = useState(false)
  const busy = action !== null

  useEffect(() => () => request.current?.abort(), [])

  useEffect(() => {
    if (!busy && nextFocus.current) {
      setFocus(nextFocus.current)
      nextFocus.current = null
    }
  }, [busy, pending, setFocus])

  async function submit(kind: Action) {
    // Both buttons share a synchronous lock, including before React re-renders.
    if (request.current || verified || (kind === "resend" && remaining > 0)) return
    clearErrors()
    setAcknowledged(false)
    const email = pending?.email ?? getValues("email")
    const address = resendOtpSchema.safeParse({ email })
    if (!address.success) {
      setError("email", { message: "Enter the email address you used to sign up." }, { shouldFocus: true })
      return
    }
    const input = kind === "verify"
      ? verifyOtpSchema.safeParse({ ...address.data, otp: getValues("otp") })
      : null
    if (input && !input.success) {
      setError("otp", { message: `Enter all ${otpPolicy.digits} digits of the code.` }, { shouldFocus: true })
      return
    }

    const controller = new AbortController()
    const { signal } = controller
    request.current = controller
    setAction(kind)
    try {
      if (input) {
        const message = await verify(input.data, signal)
        if (signal.aborted) return
        resetField("otp")
        if (message) {
          setError("otp", { message })
          nextFocus.current = "otp"
        } else {
          setVerified(true)
        }
      } else {
        const message = await resend(address.data, signal)
        if (signal.aborted) return
        if (message) {
          setError("root.resend", { message })
        } else {
          resetField("otp")
          setAcknowledged(true)
          notify.info()
          nextFocus.current = "otp"
        }
      }
    } finally {
      request.current = null
      if (!signal.aborted) setAction(null)
    }
  }

  if (verified) {
    return <p role="status" className="text-center text-sm">Email verified. Taking you to sign in…</p>
  }

  return (
    <form
      method="post"
      noValidate
      aria-busy={busy}
      className="space-y-5"
      onSubmit={event => {
        event.preventDefault()
        void submit("verify")
      }}
    >
      {pending ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/50 px-3 py-2">
          <span className="font-mono text-sm">{maskEmail(pending.email)}</span>
          <Button
            type="button"
            variant="link"
            size="sm"
            disabled={busy}
            onClick={() => {
              clearErrors()
              resetField("otp")
              setAcknowledged(false)
              nextFocus.current = "email"
              registration?.clear()
            }}
          >
            Use another email
          </Button>
        </div>
      ) : (
        <Field
          label="Registration email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          description="Enter the email address you used to sign up."
          required
          disabled={busy}
          error={errors.email?.message}
          {...register("email")}
        />
      )}
      <Field
        label="Verification code"
        required
        disabled={busy}
        description={`Enter the ${otpPolicy.digits}-digit code. Codes expire after ${otpPolicy.expiresInSeconds / 60} minutes.`}
        error={errors.otp?.message}
        renderControl={props => (
          <OTPInput
            id={props.id}
            required={props.required}
            disabled={props.disabled}
            aria-invalid={props["aria-invalid"]}
            aria-describedby={props["aria-describedby"]}
            className="h-12 font-mono text-xl md:h-12 md:text-xl"
            {...register("otp")}
          />
        )}
      />
      <Button type="submit" size="lg" disabled={busy} className="w-full">
        {action === "verify" ? <><Spinner decorative /> Verifying…</> : "Verify email"}
      </Button>
      <ResendOtp
        remaining={remaining}
        busy={busy}
        resending={action === "resend"}
        onResend={() => void submit("resend")}
      />
      {errors.root?.resend && (
        <p role="alert" className="text-sm text-destructive">{errors.root.resend.message}</p>
      )}
      {acknowledged && (
        <p role="status" className="text-sm text-muted-foreground">
          Request received. If eligible, check your inbox for the latest code.
        </p>
      )}
      <p className="text-center text-sm text-muted-foreground">
        Registration expired?{" "}
        <Link href="/sign-up" className="rounded-sm font-medium text-foreground underline-offset-4 hover:underline">
          Start again
        </Link>
      </p>
    </form>
  )
}
