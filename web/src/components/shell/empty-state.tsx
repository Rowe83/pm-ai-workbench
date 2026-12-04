import Link from "next/link"
import { Inbox } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export type EmptyStateProps = {
  title: string
  description: string
  actionLabel?: string
  actionHref?: string
  onAction?: () => void
  className?: string
}

export const EmptyState = ({
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
  className,
}: EmptyStateProps) => {
  const showAction = Boolean(actionLabel && (actionHref || onAction))

  return (
    <div
      data-testid="empty-state"
      className={cn(
        "flex flex-col items-center justify-center px-6 py-16 text-center",
        className
      )}
    >
      <Inbox
        className="mb-3 h-9 w-9 text-muted-foreground/70"
        aria-hidden
      />
      <h2 className="text-[14px] font-semibold text-foreground">{title}</h2>
      <p className="mt-2 max-w-sm text-[12.5px] leading-relaxed text-muted-foreground">
        {description}
      </p>
      {showAction ? (
        <div className="mt-4">
          {actionHref ? (
            <Button asChild size="sm" className="h-8 text-[12.5px]">
              <Link href={actionHref} aria-label={actionLabel}>
                {actionLabel}
              </Link>
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              className="h-8 text-[12.5px]"
              onClick={onAction}
              aria-label={actionLabel}
            >
              {actionLabel}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  )
}