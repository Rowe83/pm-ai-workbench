import Link from "next/link"
import {
  getNeedState,
  mockDb,
  needChatOf,
  needDecisionOf,
  type Need,
} from "@/lib/mock"

type ArtifactPanelProps = {
  need: Need
  revision: number
}

export const ArtifactPanel = ({ need, revision }: ArtifactPanelProps) => {
  void revision
  const decision = needDecisionOf(need.id)
  const chat = needChatOf(need.id)
  const state = getNeedState(need.id, mockDb)

  return (
    <aside className="flex flex-col gap-3" aria-label="产物栏">
      <div className="rounded-[10px] border border-border bg-background shadow-sm">
        <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
          <div className="text-[12.5px] font-semibold">
            结论{" "}
            <span className="font-normal text-muted-foreground">
              {decision ? `${decision.decided.length} 已定` : "—"}
            </span>
          </div>
          <Link
            href={`/make/${need.id}?tab=decision`}
            className="text-[12px] text-muted-foreground hover:text-foreground"
          >
            完整
          </Link>
        </div>
        <div className="space-y-1.5 px-3.5 py-3 text-[12px] text-muted-foreground">
          {decision ? (
            <>
              <div>已定 {decision.decided.length} 条</div>
              <div>否掉 {decision.rejected.length} 条</div>
              {decision.pending[0] ? (
                <div className="rounded-md bg-warning/10 px-2 py-1.5 text-warning">
                  待定 · {decision.pending[0].text}
                </div>
              ) : null}
            </>
          ) : (
            <div>还没聊出结论</div>
          )}
        </div>
      </div>

      <div className="rounded-[10px] border border-border bg-background shadow-sm">
        <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
          <div className="text-[12.5px] font-semibold">
            原型{" "}
            <span className="font-normal text-muted-foreground">
              {chat.version ? `v${chat.version}` : "未生成"}
            </span>
          </div>
          {chat.version ? (
            <Link
              href={`/design/${need.id}`}
              className="text-[12px] text-muted-foreground hover:text-foreground"
            >
              打开
            </Link>
          ) : null}
        </div>
        <div className="px-3.5 py-3 text-[12px] text-muted-foreground">
          {chat.version ? (
            <>
              <div>{mockDb.proto.pages.length} 屏 · L2 高保真</div>
              <div>
                {state.protoFinal ? "已定稿" : "探索稿，还没定稿"}
              </div>
            </>
          ) : (
            <div>在对话里说「生成原型」</div>
          )}
        </div>
      </div>

      <div className="rounded-[10px] border border-border bg-background shadow-sm">
        <div className="border-b border-border px-3.5 py-2.5 text-[12.5px] font-semibold">
          文档与交付{" "}
          <span className="font-normal text-muted-foreground">
            {state.docReady ? "已生成" : "未生成"}
          </span>
        </div>
        <div className="space-y-1 px-3.5 py-3 text-[12px] text-muted-foreground">
          <div>需求文档 {state.docReady ? "v1 · 6 章" : "未生成"}</div>
          <div>交付包 {state.pkgReady ? "已打包" : "未打包"}</div>
          <p className="pt-1 text-[11.5px]">
            文档由结论 + 原型 + 变更生成，不用单独写
          </p>
          <Link
            href={`/share/${need.id}`}
            className="mt-1 inline-block text-[12px] text-foreground underline"
          >
            {state.pkgReady ? "打开分享页" : "预览研发视角"}
          </Link>
        </div>
      </div>

      <div className="rounded-[10px] border border-border bg-background shadow-sm">
        <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
          <div className="text-[12.5px] font-semibold">
            UI 设计{" "}
            <span className="font-normal text-muted-foreground">
              {need.ui?.version ?? "未关联"}
            </span>
          </div>
          {need.ui ? (
            <Link
              href={`/make/${need.id}?tab=ui`}
              className="text-[12px] text-muted-foreground hover:text-foreground"
            >
              打开
            </Link>
          ) : null}
        </div>
        <div className="px-3.5 py-3 text-[12px] text-muted-foreground">
          {need.ui ? (
            <div>蓝湖定稿 · {need.ui.owner}</div>
          ) : (
            <div>还没关联蓝湖定稿</div>
          )}
        </div>
      </div>
    </aside>
  )
}
