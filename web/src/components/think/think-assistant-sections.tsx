"use client"

import { MarkdownView } from "@/components/common/markdown-view"
import { parseThinkSections } from "@/lib/think/parse-think-sections"

type ThinkAssistantSectionsProps = {
  content: string
}

const SectionCard = ({
  title,
  items,
}: {
  title: string
  items: string[]
}) => {
  if (items.length === 0) return null
  return (
    <div className="rounded-md border border-border bg-muted/40 px-2.5 py-2">
      <div className="text-[11px] font-semibold text-muted-foreground">
        {title}
      </div>
      <ul className="mt-1 space-y-0.5 text-[12.2px] leading-snug text-foreground">
        {items.map((item) => (
          <li key={`${title}-${item}`}>· {item}</li>
        ))}
      </ul>
    </div>
  )
}

export const ThinkAssistantSections = ({
  content,
}: ThinkAssistantSectionsProps) => {
  const parsed = parseThinkSections(content)
  const hasSections =
    parsed.clarifying.length > 0 ||
    parsed.nextSteps.length > 0 ||
    parsed.pickable.length > 0

  if (!hasSections) {
    return <MarkdownView content={content} className="text-[13px]" />
  }

  return (
    <div className="space-y-2">
      {parsed.body ? (
        <MarkdownView content={parsed.body} className="text-[13px]" />
      ) : null}
      <div className="space-y-1.5">
        <SectionCard title="澄清问题" items={parsed.clarifying} />
        <SectionCard title="建议下一步" items={parsed.nextSteps} />
        <SectionCard title="可勾选要点" items={parsed.pickable} />
      </div>
    </div>
  )
}
