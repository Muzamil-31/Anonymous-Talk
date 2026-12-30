import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

type ResendOtpProps = {
  remaining: number
  busy: boolean
  resending: boolean
  onResend: () => void
}

export function ResendOtp({ remaining, busy, resending, onResend }: ResendOtpProps) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-2 text-sm text-muted-foreground">
      <span>Didn’t get a code?</span>
      <Button
        type="button"
        variant="link"
        className="px-1 tabular-nums"
        disabled={busy || remaining > 0}
        onClick={onResend}
      >
        {resending ? <><Spinner decorative /> Requesting…</> :
          remaining > 0 ? `Resend in ${remaining}s` : "Resend code"}
      </Button>
    </div>
  )
}
