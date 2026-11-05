"use client"

import Link from "next/link"
import type { Decision } from "@/lib/mock"
import type {
  ElementProps,
  ProtoDocument,
  ProtoElement,
  RightTab,
} from "@/lib/proto"
import { cn } from "@/lib/utils"

type CanvasRightPanelProps = {
  needId: string
  doc: ProtoDocument
  tab: RightTab
  selected: ProtoElement | null
  decision?: Decision
  onTabChange: (tab: RightTab) => void
  onPatch: (
    patch: ElementProps,
    source: "prop",
    summary: string
  ) => void
}

export const CanvasRightPanel = ({
  needId,
  doc,
  tab,
  selected,
  decision,
  onTabChange,
  onPatch,
}: CanvasRightPanelProps) => {
  return (
    <aside className="overflow-auto border-l border-border bg-background">
      <div className="flex border-b border-border">
        {(
          [
            ["source", "来源"],
            ["map", "文档对照"],
            ["prop", "属性"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={cn(
              "flex-1 border-b-2 py-2.5 text-[12.5px]",
              tab === key
                ? "border-foreground font-medium"
                : "border-transparent text-muted-foreground"
            )}
            onClick={() => onTabChange(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="space-y-4 p-3.5 text-[12.2px] text-muted-foreground">
        {tab === "source" ? (
          <>
            <section>
              <h3 className="mb-2 text-[11px] font-semibold tracking-wide text-foreground">
                本次生成依据 · {decision?.decided.length ?? 0} 条已定
              </h3>
              <ul className="space-y-2">
                {(decision?.decided ?? []).slice(0, 4).map((item, index) => (
                  <li key={item.text}>
                    <Link
                      href={`/make/${needId}?tab=decision`}
                      className="block rounded-md px-1 py-1 hover:bg-muted"
                    >
                      <span className="mr-1 text-[11px]">#{index + 1}</span>
                      <b className="text-foreground">{item.text}</b>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
            <p className="rounded-md bg-warning/10 px-2.5 py-2 text-warning">
              生成依据来自「结论」。要改规则回结论，不要只在画布改业务。
            </p>
          </>
        ) : null}

        {tab === "map" ? (
          <>
            <p>原型是源头，文档是投影。</p>
            {selected ? (
              <div className="rounded-md bg-muted px-2.5 py-2">
                <div className="font-medium text-foreground">
                  {selected.name}
                </div>
                <div className="mt-1">
                  {selected.docClauseId
                    ? `已映射条款 ${selected.docClauseId}`
                    : (selected.note ?? "文档未描述（orphan）")}
                </div>
              </div>
            ) : (
              <p>选中元素查看映射。</p>
            )}
            <section>
              <h3 className="mb-1 font-semibold text-foreground">缺口</h3>
              <ul className="space-y-1">
                {doc.elements
                  .filter((item) => !item.docClauseId)
                  .map((item) => (
                    <li key={item.id} className="text-destructive">
                      ● {item.name}
                    </li>
                  ))}
              </ul>
            </section>
          </>
        ) : null}

        {tab === "prop" ? (
          selected ? (
            <div className="space-y-3">
              <div>
                <div className="mb-1 text-[11px] font-semibold text-foreground">
                  {selected.name}
                </div>
                <label className="block text-[11.5px]">
                  文案
                  <input
                    key={`${selected.id}-${selected.props.text ?? ""}`}
                    className="mt-1 h-8 w-full rounded-md border border-border bg-background px-2"
                    defaultValue={selected.props.text ?? ""}
                    onBlur={(event) => {
                      const next = event.target.value
                      if (next === (selected.props.text ?? "")) return
                      onPatch(
                        { text: next },
                        "prop",
                        `文案改为「${next.slice(0, 12)}」`
                      )
                    }}
                    aria-label="元素文案"
                  />
                </label>
              </div>
              <label className="block text-[11.5px]">
                圆角 {selected.props.radius ?? 9}px
                <input
                  type="range"
                  min={0}
                  max={20}
                  defaultValue={selected.props.radius ?? 9}
                  className="mt-2 w-full"
                  onMouseUp={(event) => {
                    const radius = Number(event.currentTarget.value)
                    onPatch({ radius }, "prop", `圆角调整为 ${radius}px`)
                  }}
                  onTouchEnd={(event) => {
                    const radius = Number(event.currentTarget.value)
                    onPatch({ radius }, "prop", `圆角调整为 ${radius}px`)
                  }}
                  aria-label="圆角"
                />
              </label>
              <div className="flex gap-2">
                {["#5b5bea", "#25a97a", "#1a1a1a"].map((color) => (
                  <button
                    key={color}
                    type="button"
                    className="h-7 w-7 rounded-full border border-border"
                    style={{ background: color }}
                    aria-label={`设为主色 ${color}`}
                    onClick={() =>
                      onPatch(
                        { background: color, color },
                        "prop",
                        `主色改为 ${color}`
                      )
                    }
                  />
                ))}
              </div>
              <p className="text-[11.5px] text-warning">
                业务规则不在属性面板改。
              </p>
            </div>
          ) : (
            <p>点选舞台元素后可改 props。</p>
          )
        ) : null}
      </div>
    </aside>
  )
}
