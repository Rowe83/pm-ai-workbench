import Link from "next/link"

type NeedTabPlaceholderProps = {
  needId: string
  title: string
}

export const NeedTabPlaceholder = ({
  needId,
  title,
}: NeedTabPlaceholderProps) => (
  <div className="space-y-3">
    <p className="text-foreground">{title}</p>
    <p>后续接入业务空间后在此展示</p>
    <Link
      href={`/make/${needId}`}
      className="inline-flex h-8 items-center rounded-[10px] border border-border px-3 text-[13px]"
    >
      回到会话
    </Link>
  </div>
)