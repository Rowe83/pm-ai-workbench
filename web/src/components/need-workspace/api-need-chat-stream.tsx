"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { DocDraftCard } from "@/components/need-workspace/doc-draft-card"
import type { LiveDocDraft } from "@/components/need-workspace/use-doc-draft-stream"
import { readDocMessageMeta } from "@/lib/needs/doc-gaps"
import type { NeedMessageApi } from "@/lib/needs"

type ApiNeedChatStreamProps = {
  needId: string
  messages: NeedMessageApi[]
  liveDoc?: LiveDocDraft | null
  onRetryDoc?: () => void
}

export const ApiNeedChatStream = ({
  needId,
  messages,
  liveDoc = null,
  onRetryDoc,
}: ApiNeedChatStreamProps) => {
  return (
    <div className="min-h-0 flex-1 space-y-3.5 overflow-auto px-4 py-4">
      {messages.map((message) => {
        if (message.role === "system") {
          return (
            <div
              key={message.id}
              className="text-center text-[11.5px] text-muted-foreground"
            >
              {message.content}
            </div>
          )
        }

        if (message.role === "user") {
          return (
            <div key={message.id} className="flex gap-2.5">
              <div className="grid h-7 w-7 place-items-center rounded-full bg-secondary text-[11px] font-semibold">
                你
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1 text-[11.5px] text-muted-foreground">
                  你
                </div>
                <div className="rounded-xl bg-[#ececee] px-3.5 py-2.5 text-[12.8px] leading-relaxed whitespace-pre-wrap">
                  {message.content}
                </div>
              </div>
            </div>
          )
        }

        if (message.role === "assistant") {
          return (
            <div key={message.id} className="flex gap-2.5">
              <div className="grid h-7 w-7 place-items-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground">
                AI
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1 text-[11.5px] text-muted-foreground">
                  助手
                </div>
                <div className="rounded-xl bg-muted px-3.5 py-2.5 text-[12.8px] leading-relaxed whitespace-pre-wrap">
                  {message.content}
                </div>
              </div>
            </div>
          )
        }

        if (message.role === "proto") {
          return (
            <div key={message.id} className="flex gap-2.5">
              <div className="grid h-7 w-7 place-items-center rounded-full bg-muted text-[11px]">
                ▤
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex items-center gap-2 text-[11.5px] text-muted-foreground">
                  <span>原型</span>
                  <Link
                    href={`/design/${needId}`}
                    className="font-medium text-foreground underline-offset-2 hover:underline"
                  >
                    打开画布
                  </Link>
                </div>
                <div className="rounded-xl border border-border px-3.5 py-3 text-[12.8px] leading-relaxed whitespace-pre-wrap text-foreground">
                  {message.content}
                </div>
              </div>
            </div>
          )
        }

        if (message.role === "doc") {
          const docMeta = readDocMessageMeta(message.meta)
          if (docMeta) {
            return (
              <DocRow key={message.id}>
                <DocDraftCard
                  content={message.content}
                  gaps={docMeta.gaps}
                  draftVersion={docMeta.draft_version}
                  protoVersion={docMeta.proto_version}
                  structureWarnings={docMeta.structure_warnings}
                  status="done"
                />
              </DocRow>
            )
          }
          return (
            <DocRow key={message.id} label="文档">
              <div className="rounded-xl border border-border px-3.5 py-3 text-[12.8px] leading-relaxed whitespace-pre-wrap text-foreground">
                {message.content}
              </div>
            </DocRow>
          )
        }

        return null
      })}
      {liveDoc ? (
        <DocRow>
          <DocDraftCard
            content={liveDoc.content}
            gaps={liveDoc.gaps}
            status={liveDoc.status}
            errorMessage={liveDoc.errorMessage}
            onRetry={onRetryDoc}
          />
        </DocRow>
      ) : null}
    </div>
  )
}

type DocRowProps = {
  label?: string
  children: ReactNode
}

const DocRow = ({ label = "文档", children }: DocRowProps) => (
  <div className="flex gap-2.5">
    <div className="grid h-7 w-7 place-items-center rounded-full bg-muted text-[11px]">
      ▤
    </div>
    <div className="min-w-0 flex-1">
      <div className="mb-1 text-[11.5px] text-muted-foreground">{label}</div>
      {children}
    </div>
  </div>
)