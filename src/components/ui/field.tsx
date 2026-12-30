import { useId, type ComponentProps, type ReactNode } from "react"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

type FieldProps = ComponentProps<typeof Input> & {
  label: ReactNode
  description?: ReactNode
  error?: string
  wrapperClassName?: string
  renderControl?: (props: ComponentProps<typeof Input>) => ReactNode
}

function Field({
  label,
  description,
  error,
  wrapperClassName,
  renderControl,
  id,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  ...props
}: FieldProps) {
  const generatedId = useId()
  const controlId = id ?? generatedId
  const descriptionId = description ? `${controlId}-description` : undefined
  const errorId = error ? `${controlId}-error` : undefined
  const controlProps: ComponentProps<typeof Input> = {
    ...props,
    id: controlId,
    "aria-invalid": error ? true : invalid,
    "aria-describedby": [describedBy, descriptionId, errorId].filter(Boolean).join(" ") || undefined,
  }

  return (
    <div data-slot="field" className={cn("space-y-2", wrapperClassName)}>
      <Label htmlFor={controlId} disabled={props.disabled}>
        {label}
        {props.required && <span aria-hidden="true">*</span>}
      </Label>
      {renderControl ? renderControl(controlProps) : <Input {...controlProps} />}
      {description && (
        <p id={descriptionId} className="text-sm text-muted-foreground">{description}</p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-sm text-destructive">{error}</p>
      )}
    </div>
  )
}

export { Field, type FieldProps }
