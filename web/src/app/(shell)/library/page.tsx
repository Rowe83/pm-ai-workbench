import { LibraryView } from "@/components/library/library-view"

type LibraryPageProps = {
  searchParams: Promise<{ item?: string }>
}

export default async function LibraryPage({ searchParams }: LibraryPageProps) {
  const { item } = await searchParams
  return <LibraryView initialItemId={item ?? null} />
}
