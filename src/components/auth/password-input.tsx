"use client"

import { useState, type ComponentProps } from "react"
import { Eye, EyeOff } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

type PasswordInputProps = Omit<ComponentProps<typeof Input>, "type">

function PasswordInput({
  className,
  autoComplete = "current-password",
  disabled,
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye

  return (
    <div data-slot="password-input" className="relative">
      <Input
        {...props}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        disabled={disabled}
        className={cn("pe-11", className)}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={disabled}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-controls={props.id}
        className="absolute end-1 top-1/2 -translate-y-1/2 text-muted-foreground motion-reduce:transition-none"
        onClick={() => setVisible(current => !current)}
      >
        <Icon aria-hidden="true" />
      </Button>
    </div>
  )
}

export { PasswordInput, type PasswordInputProps }
