import Link from "next/link"
import {
  computeStage,
  getNeedState,
  mockDb,
  needDecisionOf,
  nextAction,
  stageLabel,
  STAGES,
  type Need,
} from "@/lib/mock"
import { DocDraftCard } from "@/components/need-workspace/doc-draft-card"
import { NeedTabPlaceholder } from "@/components/need-workspace/need-tab-placeholder"
import { ShellPage } from "@/components/shell/shell-page"
import type { DeepTabKey } from "@/lib/needs/deep-tab"
import type { LatestDocDraft } from "@/lib/needs/latest-doc"
import { cn } from "@/lib/utils"

export type { DeepTabKey } from "@/lib/needs/deep-tab"

type DeepTabsProps = {
  need: Need
  tab: DeepTabKey
  /** Latest `role=doc` draft from the shared need messages; mock needs have none. */
  docDraft?: LatestDocDraft | null
}

export const DeepTabs = ({ need, tab, docDraft = null }: DeepTabsProps) => {
  const state = getNeedState(need.id, mockDb)
  const stage = computeStage(need.id, mockDb)
  const decision = needDecisionOf(need.id)
  const action = nextAction(need.id, mockDb)

  const tabs: { key: DeepTabKey; label: string; ok: boolean }[] = [
    { key: "decision", label: "结论", ok: Boolean(decision) },
    { key: "evidence", label: "依据", ok: false },
    { key: "progress", label: "进展", ok: false },
    { key: "ui", label: "UI 设计", ok: Boolean(need.ui) },
    { key: "diagram", label: "图", ok: state.protoReady },
    { key: "doc", label: "需求文档", ok: state.docReady },
    { key: "pkg", label: "交付包", ok: state.pkgReady },
  ]

  return (
    <ShellPage>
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
          <h1 className="text-base font-semibold">{need.name}</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {need.chatId
              ? "想法来自对话 · 这里是产物深视图"
              : "还没有对话 · 先聊清楚，再动手画"}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/make/${need.id}`}
            className="inline-flex h-[30px] items-center rounded-[7px] border border-border px-3 text-[12.5px]"
          >
            ← 回到会话
          </Link>
          {state.protoReady ? (
            <Link
              href={`/design/${need.id}`}
              className="inline-flex h-[30px] items-center rounded-[7px] border border-border px-3 text-[12.5px]"
            >
              打开原型
            </Link>
          ) : null}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        {STAGES.map((label, index) => (
          <div key={label} className="flex items-center gap-1.5">
            <span
              className={cn(
                "inline-flex h-6 items-center rounded-md px-2 text-[11.5px]",
                index < stage
                  ? "bg-success/10 text-success"
                  : index === stage
                    ? "bg-secondary font-medium text-foreground"
                    : "bg-muted text-muted-foreground"
              )}
            >
              {index < stage ? "✓ " : `${index + 1} `}
              {label}
            </span>
            {index < STAGES.length - 1 ? (
              <span className="text-muted-foreground" aria-hidden>
                ·
              </span>
            ) : null}
          </div>
        ))}
        <span className="ml-2 text-[11.5px] text-muted-foreground">
          当前：{stageLabel(stage)}
          {!action.disabled ? ` · 下一步 ${action.label}` : ""}
        </span>
      </div>

      <div className="overflow-hidden rounded-[10px] border border-border bg-background shadow-sm">
        <div className="flex gap-1 border-b border-border px-2">
          {tabs.map((item) => (
            <Link
              key={item.key}
              href={`/make/${need.id}?tab=${item.key}`}
              className={cn(
                "border-b-2 px-3 py-2.5 text-[12.5px]",
                tab === item.key
                  ? "border-foreground font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
              aria-current={tab === item.key ? "page" : undefined}
            >
              {item.label}
              <span className="ml-1 text-[11px]">
                {item.ok ? "✓" : "—"}
              </span>
            </Link>
          ))}
        </div>
        <div className="p-6 text-[12.8px] leading-relaxed text-muted-foreground">
          {tab === "decision" ? (
            decision ? (
              <div className="space-y-4">
                <section>
                  <h2 className="mb-2 text-[13px] font-semibold text-foreground">
                    已定 {decision.decided.length}
                  </h2>
                  <ul className="space-y-2">
                    {decision.decided.map((item) => (
                      <li key={item.text}>
                        <b className="text-foreground">{item.text}</b>
                        {item.basis ? (
                          <div className="text-[11.5px]">依据：{item.basis}</div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
                <section>
                  <h2 className="mb-2 text-[13px] font-semibold text-foreground">
                    否掉 {decision.rejected.length}
                  </h2>
                  <ul className="space-y-1">
                    {decision.rejected.map((item) => (
                      <li key={item.text}>{item.text}</li>
                    ))}
                  </ul>
                </section>
                <section>
                  <h2 className="mb-2 text-[13px] font-semibold text-foreground">
                    还没定 {decision.pending.length}
                  </h2>
                  <ul className="space-y-1">
                    {decision.pending.map((item) => (
                      <li key={item.text}>{item.text}</li>
                    ))}
                  </ul>
                </section>
              </div>
            ) : (
              <p>还没有结论。回到会话聊透后再看这里。</p>
            )
          ) : null}

          {tab === "evidence" ? (
            <NeedTabPlaceholder needId={need.id} title="依据" />
          ) : null}
          {tab === "progress" ? (
            <NeedTabPlaceholder needId={need.id} title="进展" />
          ) : null}

          {tab === "ui" ? (
            need.ui ? (
              <div className="space-y-2">
                <div>
                  <b className="text-foreground">{need.ui.version}</b>
                </div>
                <div>项目：{need.ui.project}</div>
                <div>负责人：{need.ui.owner}</div>
                <a
                  href={need.ui.link}
                  target="_blank"
                  rel="noreferrer"
                  className="text-foreground underline"
                >
                  打开蓝湖链接
                </a>
              </div>
            ) : (
              <p>还没有关联 UI 定稿（空态）。</p>
            )
          ) : null}

          {tab === "diagram" ? (
            state.protoReady ? (
              <div className="space-y-2">
                <p className="text-foreground">
                  流程图 / 状态机随原型产出（Mock）。
                </p>
                <p>页面：{mockDb.proto.pages.join(" / ")}</p>
                <Link href={`/design/${need.id}`} className="underline">
                  去画布查看
                </Link>
              </div>
            ) : (
              <p>还没有图。生成原型后会一起产出页面流与状态机。</p>
            )
          ) : null}

          {tab === "doc" ? (
            state.docReady && docDraft ? (
              <DocDraftCard
                content={docDraft.content}
                gaps={docDraft.gaps}
                status="done"
              />
            ) : state.docReady ? (
              <div className="space-y-2">
                <p className="text-foreground">
                  文档 {mockDb.doc.meta.version} · 来自{" "}
                  {mockDb.doc.meta.fromProto}
                </p>
                <p>缺口 {mockDb.doc.gaps.length} 处：</p>
                <ul className="list-disc pl-5">
                  {mockDb.doc.gaps.map((gap) => (
                    <li key={gap.text}>{gap.text}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p>文档尚未生成。在会话里说「出文档」。</p>
            )
          ) : null}

          {tab === "pkg" ? (
            <div className="space-y-3">
              {state.pkgReady ? (
                <p className="text-foreground">交付包已就绪（Mock）。</p>
              ) : (
                <p>
                  交付包未打包。探索稿不可打包；定稿并出文档后可在后续波次完成打包。
                </p>
              )}
              <p className="text-[12px] text-muted-foreground">
                {state.pkgReady
                  ? "研发视角只读：结论摘要 · 条款对照 · 留言"
                  : "仍可预览探索稿快照（不可当正式交付）"}
              </p>
              <Link
                href={`/share/${need.id}`}
                className="inline-flex h-[30px] items-center rounded-[7px] border border-border px-3 text-[12.5px] hover:bg-muted"
              >
                {state.pkgReady ? "打开分享页" : "预览研发视角"}
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </ShellPage>
  )
}
