import Link from "next/link"
import {
  libraryRefHref,
  libraryRefSummary,
  libraryRefsPanelState,
} from "@/lib/needs"
import type { NeedLibraryRef } from "@/lib/needs"

type LibraryRefsPanelProps = {
  items: NeedLibraryRef[]
  loading?: boolean
  error?: string | null
}

const PanelBody = ({ items, loading, error }: LibraryRefsPanelProps) => {
  const state = libraryRefsPanelState({ items, loading, error })

  if (state === "loading") {
    return (
      <p className="mt-2 text-[12px] text-muted-foreground" role="status">
        加载引用…
      </p>
    )
  }
  if (state === "error") {
    return (
      <p
        className="mt-2 rounded-md border border-destructive/20 bg-destructive/5 px-2 py-1.5 text-[12px] text-destructive"
        role="alert"
      >
        {error}
      </p>
    )
  }
  if (state === "empty") {
    return (
      <p className="mt-2 text-[12px] text-muted-foreground">本需求未引用知识库</p>
    )
  }
  return (
    <ul className="mt-2 flex flex-col gap-1.5">
      {items.map((item) => (
        <li key={item.library_item_id}>
          <Link
            href={libraryRefHref(item.library_item_id)}
            aria-label={`打开知识库：${item.title}，${libraryRefSummary(item)}`}
            className="block rounded-md border border-border px-2.5 py-1.5 transition-colors hover:bg-muted/60"
          >
            <span className="line-clamp-2 text-[12px] font-medium text-foreground">
              {item.title}
            </span>
            <span className="mt-0.5 block text-[11px] text-muted-foreground">
              {libraryRefSummary(item)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export const LibraryRefsPanel = ({
  items,
  loading = false,
  error = null,
}: LibraryRefsPanelProps) => (
  <section
    className="mt-4 border-t border-border pt-3"
    aria-label="引用的知识条目"
  >
    <h3 className="text-[12.5px] font-semibold text-foreground">引用的知识</h3>
    <PanelBody items={items} loading={loading} error={error} />
  </section>
)
