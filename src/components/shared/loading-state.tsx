import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"

type LoadingStateProps = {
  variant?: "page" | "section"
  label?: string
  className?: string
}

function LoadingState({ variant = "section", label, className }: LoadingStateProps) {
  const page = variant === "page"
  return (
    <div data-slot="loading-state" className={cn("w-full space-y-5", page && "py-8", className)}>
      <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner decorative />
        {label ?? (page ? "Loading page…" : "Loading section…")}
      </div>
      {page && <Skeleton className="h-9 w-2/5 max-w-xs" />}
      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        {Array.from({ length: page ? 5 : 3 }, (_, index) => (
          <div key={index} className="flex items-center gap-3 p-4">
            <Skeleton className="size-9 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-1/3" />
              <Skeleton className="h-3 w-4/5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export { LoadingState, type LoadingStateProps }
