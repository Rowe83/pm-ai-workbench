import Link from "next/link"
import { ShellPlaceholder } from "@/components/shell/shell-placeholder"

type DesignPageProps = {
  params: Promise<{ id: string }>
}

export default async function DesignPlaceholderPage({
  params,
}: DesignPageProps) {
  const { id } = await params

  return (
    <div className="min-h-dvh bg-sidebar p-8">
      <Link
        href={`/make/${id}`}
        className="mb-4 inline-flex text-[12.5px] text-muted-foreground hover:text-foreground"
      >
        ← 回需求会话
      </Link>
      <ShellPlaceholder
        title={`画布 ${id}`}
        description="原型画布将在 U.5 接入 Mock DSL；当前为占位，避免工作区「打开画布」404。"
      />
    </div>
  )
}
