import Link from "next/link"
import { DocTabWorkspace } from "@/components/need-workspace/doc-tab-workspace"
import { ShellPage } from "@/components/shell/shell-page"
import { pickLatestDocMessage } from "@/lib/needs/latest-doc"
import type { NeedApi, NeedMessageApi } from "@/lib/needs"

type ApiDocTabProps = {
  need: NeedApi
  messages: NeedMessageApi[]
}

/** make/[id]?tab=doc for API-backed needs: latest role=doc message + real gaps. */
export const ApiDocTab = ({ need, messages }: ApiDocTabProps) => {
  const draft = need.doc_ready ? pickLatestDocMessage(messages) : null

  return (
    <ShellPage className="px-6 pb-16 pt-7 lg:px-10">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <div className="mb-1 text-[12px] text-muted-foreground">
            <Link href="/today" className="hover:text-foreground">
              首页
            </Link>
            {" / "}
            <Link href="/needs?tab=confirmed" className="hover:text-foreground">
              我的需求
            </Link>
            {" / "}
            <b className="text-foreground">{need.name}</b>
          </div>
          <h1 className="text-base font-semibold">需求文档</h1>
        </div>
        <Link
          href={`/make/${need.id}`}
          className="inline-flex h-[30px] items-center rounded-[7px] border border-border px-3 text-[12.5px]"
        >
          ← 回到会话
        </Link>
      </div>
      <div className="rounded-[10px] border border-border bg-background p-6 shadow-sm">
        {draft ? (
          <DocTabWorkspace need={need} draft={draft} />
        ) : (
          <p className="text-[12.8px] leading-relaxed text-muted-foreground">
            文档尚未生成。在会话里说「出文档」。
          </p>
        )}
      </div>
    </ShellPage>
  )
}