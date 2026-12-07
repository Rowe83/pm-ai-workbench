import { cn } from "@/lib/utils"

type ShellPageProps = {
  children: React.ReactNode
  className?: string
  tight?: boolean
}

export const ShellPage = ({
  children,
  className,
  tight = false,
}: ShellPageProps) => (
  <div
    className={cn(
      tight ? "w-full p-0" : "w-full max-w-[1120px] px-10 pb-16 pt-[34px]",
      className
    )}
  >
    {children}
  </div>
)
