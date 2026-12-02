import { DeepTabs, type DeepTabKey } from "@/components/need-workspace/deep-tabs"
import { NeedWorkspace } from "@/components/need-workspace/need-workspace"
import { mockDb } from "@/lib/mock"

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
  // Mock 种子需求走 DeepTabs；attach-need 等真库 id 不在 Mock 里，交由 NeedWorkspace 拉 API
  const need = mockDb.needs.find((item) => item.id === id)

  if (need && isDeepTab(tab)) {
    return <DeepTabs need={need} tab={tab} />
  }

  return <NeedWorkspace needId={id} tab={tab} />
}
