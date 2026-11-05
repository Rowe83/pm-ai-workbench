import { DeepTabs, type DeepTabKey } from "@/components/need-workspace/deep-tabs"
import { NeedWorkspace } from "@/components/need-workspace/need-workspace"
import { mockDb } from "@/lib/mock"
import { ShellPlaceholder } from "@/components/shell/shell-placeholder"

type MakeNeedPageProps = {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string }>
}

const isDeepTab = (value: string | undefined): value is DeepTabKey =>
  value === "decision" ||
  value === "ui" ||
  value === "diagram" ||
  value === "doc" ||
  value === "pkg"

export default async function MakeNeedPage({
  params,
  searchParams,
}: MakeNeedPageProps) {
  const { id } = await params
  const { tab } = await searchParams
  const need = mockDb.needs.find((item) => item.id === id)

  if (!need) {
    return (
      <ShellPlaceholder
        title="需求不存在"
        description={`找不到 ${id}，请回需求池重选。`}
      />
    )
  }

  if (isDeepTab(tab)) {
    return <DeepTabs need={need} tab={tab} />
  }

  return <NeedWorkspace needId={id} />
}
