"use client"

import type { ComponentProps } from "react"

import { Input } from "@/components/ui/input"
import { otpPolicy } from "@/constants/auth"
import { cn } from "@/lib/utils"

type OTPInputProps = Omit<
  ComponentProps<typeof Input>,
  "type" | "inputMode" | "autoComplete" | "minLength" | "maxLength" | "pattern" | "value" | "defaultValue"
> & {
  value?: string
  defaultValue?: string
}

function OTPInput({ className, onChange, ...props }: OTPInputProps) {
  return (
    <Input
      {...props}
      data-slot="otp-input"
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      minLength={otpPolicy.digits}
      maxLength={otpPolicy.digits}
      pattern={`[0-9]{${otpPolicy.digits}}`}
      className={cn("text-center tracking-[0.4em] tabular-nums", className)}
      onChange={event => {
        const input = event.currentTarget
        const digits = input.value.replace(/[^0-9]/g, "").slice(0, otpPolicy.digits)
        if (input.value !== digits) input.value = digits
        onChange?.(event)
      }}
    />
  )
}

export { OTPInput, type OTPInputProps }
