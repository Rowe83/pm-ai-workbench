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
      tight ? "w-full p-0" : "w-full max-w-[1160px] px-10 pb-[72px] pt-7",
      className
    )}
  >
    {children}
  </div>
)
