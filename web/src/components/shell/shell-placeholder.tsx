type ShellPlaceholderProps = {
  title: string
  description: string
}

export const ShellPlaceholder = ({
  title,
  description,
}: ShellPlaceholderProps) => {
  return (
    <div className="mx-auto max-w-[1120px] px-10 pb-16 pt-[34px]">
      <p className="text-[11.5px] font-semibold tracking-wide text-muted-foreground">
        Wave U · Shell
      </p>
      <h1 className="mt-1 text-base font-semibold tracking-tight text-foreground">
        {title}
      </h1>
      <p className="mt-1 text-xs text-muted-foreground">{description}</p>
    </div>
  )
}
