"use client"

import { FileText, PanelsTopLeft } from "lucide-react"
import { refLabel } from "@/components/studio/artifacts/artifact-logic"
import type { ConversationMessageViewProps } from "@/components/studio/conversation/types"

const FEED_WIDTH = "mx-auto w-[min(740px,91%)]"

export const ConversationMessageView = ({
  message,
  located,
  onOpenArtifact,
}: ConversationMessageViewProps) => {
  const locatedAttr = located ? "true" : "false"

  if (message.role === "system") {
    return (
      <div
        data-testid="conversation-message"
        data-role="system"
        data-message-id={message.id}
        data-located={locatedAttr}
        className={FEED_WIDTH}
      >
        <p className="mb-4 rounded-[9px] bg-muted px-3 py-1.5 text-[12.5px] text-muted-foreground">
          {message.content}
        </p>
      </div>
    )
  }

  if (message.role === "user") {
    return (
      <div
        data-testid="conversation-message"
        data-role="user"
        data-message-id={message.id}
        data-located={locatedAttr}
        className={FEED_WIDTH}
      >
        <p className="mx-auto mb-6 w-fit max-w-[89%] whitespace-pre-wrap break-words rounded-[15px] rounded-br-[4px] bg-accent px-4 py-2.5 text-[14.5px] leading-[1.7]">
          {message.content}
        </p>
      </div>
    )
  }

  const refs = message.artifactRefs ?? []
  const citations = message.citations ?? []
  const streaming = message.role === "delta"

  return (
    <div
      data-testid="conversation-message"
      data-role={message.role}
      data-message-id={message.id}
      data-located={locatedAttr}
      className={FEED_WIDTH}
    >
      <div className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold">
        <span
          aria-hidden="true"
          className="grid size-6 place-items-center rounded-[8px] bg-gradient-to-br from-[#4259f6] to-[#1526a7] text-[11px] font-bold text-white"
        >
          知
        </span>
        知行
      </div>
      <div className="mb-6 whitespace-pre-wrap break-words text-[14.5px] leading-[1.85]">
        {message.content}
        {streaming ? (
          <span
            aria-hidden="true"
            className="ml-0.5 inline-block h-[15px] w-[2px] animate-pulse bg-primary align-middle"
          />
        ) : null}
      </div>
      {refs.length > 0 ? (
        <div className="-mt-3 mb-6 flex flex-wrap gap-2">
          {refs.map((ref) => (
            <button
              key={ref.artifactId}
              type="button"
              data-testid="conversation-ref"
              onClick={() => onOpenArtifact(ref)}
              className="inline-flex items-center gap-1.5 rounded-[9px] border border-border bg-accent/60 px-2.5 py-1 text-[13px] text-primary transition hover:bg-accent"
            >
              {ref.kind === "prototype" ? (
                <PanelsTopLeft className="size-4" aria-hidden="true" />
              ) : (
                <FileText className="size-4" aria-hidden="true" />
              )}
              {refLabel(ref)}
            </button>
          ))}
        </div>
      ) : null}
      {citations.length > 0 ? (
        <div className="mb-6 flex flex-wrap gap-1.5">
          {citations.map((citation) => (
            <span
              key={citation.chunkId}
              title={citation.excerpt}
              className="max-w-full truncate rounded-[7px] border border-border bg-muted/60 px-2 py-0.5 text-[12px] text-muted-foreground"
            >
              {citation.title}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  )
}
