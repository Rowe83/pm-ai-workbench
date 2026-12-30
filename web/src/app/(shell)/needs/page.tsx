import { StudioEntry } from "@/components/shell/studio-entry"
import { NeedsView } from "@/components/needs/needs-view"
import { StudioNeedsPage } from "@/components/shell/studio-needs-page"

type NeedsPageProps = {
  searchParams: Promise<{ tab?: string }>
}

export default async function NeedsPage({ searchParams }: NeedsPageProps) {
  const { tab } = await searchParams
  return <StudioEntry studio={<StudioNeedsPage tab={tab} />} legacy={<NeedsView tab={tab} />} />
}
