import { NeedsView } from "@/components/needs/needs-view"

type NeedsPageProps = {
  searchParams: Promise<{ tab?: string }>
}

export default async function NeedsPage({ searchParams }: NeedsPageProps) {
  const { tab } = await searchParams
  return <NeedsView tab={tab} />
}