import { ShellPlaceholder } from "@/components/shell/shell-placeholder"

type MakeNeedPageProps = {
  params: Promise<{ id: string }>
}

export default async function MakeNeedPage({ params }: MakeNeedPageProps) {
  const { id } = await params

  return (
    <ShellPlaceholder
      title={`需求 ${id}`}
      description="需求工作区将在 U.4 接入；首页「继续」已可跳到本路由。"
    />
  )
}
