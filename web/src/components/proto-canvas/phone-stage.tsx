"use client"

import type {
  ProtoDocument,
  ProtoElement,
  UiState,
} from "@/lib/proto"
import { cn } from "@/lib/utils"

type PhoneStageProps = {
  doc: ProtoDocument
  pageIndex: number
  uiState: UiState
  lofi: boolean
  selectedElementId: string | null
  onSelect: (elementId: string) => void
}

const emptyCopy = ["尚未获得手机号，无法继续", "验证码已过期", "暂无内容"]
const loadingCopy = ["正在登录…", "正在校验验证码…", "加载中…"]

export const PhoneStage = ({
  doc,
  pageIndex,
  uiState,
  lofi,
  selectedElementId,
  onSelect,
}: PhoneStageProps) => {
  const page = doc.pages[pageIndex]
  const byId = (id: string) => doc.elements.find((item) => item.id === id)

  return (
    <div className="flex w-full max-w-[400px] flex-col items-center">
      <div className="mb-2 flex w-full justify-between text-[11px] text-muted-foreground">
        <span>
          {page?.name ?? "页面"} · {doc.viewport.w}×{doc.viewport.h} ·{" "}
          {lofi ? "线框" : "高保真"}
        </span>
        <span>
          四态：
          {{ default: "默认", empty: "空", error: "错", loading: "载" }[uiState]}
        </span>
      </div>
      <div
        className={cn(
          "w-[375px] overflow-hidden rounded-[13px] border border-[#eceeef] bg-white shadow-[0_10px_34px_rgba(20,26,32,0.11)]",
          lofi && "grayscale contrast-[0.96]"
        )}
      >
        <div className="flex h-6 items-center justify-between border-b border-[#f3f4f5] bg-[#fcfcfd] px-3 text-[9.5px] text-[#a3a9ad]">
          <span>9:41</span>
          <span>●●● ⌁</span>
        </div>
        {uiState === "empty" || uiState === "loading" ? (
          <div className="grid min-h-[300px] place-items-center px-6 text-center">
            {uiState === "loading" ? (
              <div>
                <div className="mx-auto h-5 w-5 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground" />
                <div className="mt-2.5 text-[11.5px] text-muted-foreground">
                  {loadingCopy[pageIndex] ?? "加载中…"}
                </div>
              </div>
            ) : (
              <div>
                <div className="text-[30px]">∅</div>
                <div className="mt-2 text-[12px] text-muted-foreground">
                  {emptyCopy[pageIndex] ?? "暂无内容"}
                </div>
                <div className="mt-1 text-[10.5px] text-[#b6babe]">
                  空态需要给出下一步动作
                </div>
              </div>
            )}
          </div>
        ) : pageIndex === 0 ? (
          <LoginMock
            byId={byId}
            selectedElementId={selectedElementId}
            showError={uiState === "error"}
            onSelect={onSelect}
          />
        ) : pageIndex === 1 ? (
          <div className="min-h-[300px] px-5 py-6">
            <h1 className="text-[18px] font-semibold">输入验证码</h1>
            <p className="mt-1 text-[12px] text-muted-foreground">
              已发送至 138****6688
            </p>
            <Field label="6 位验证码">
              <div className="flex justify-between rounded-[9px] bg-[#f6f6f7] px-3 py-2.5 text-[12.5px]">
                <span>2 5 9 _ _ _</span>
                <span className="font-semibold text-[#5b5bea]">58s</span>
              </div>
            </Field>
            {uiState === "error" ? (
              <p className="mt-2 text-[12px] text-destructive">
                验证码已过期，请重新获取
              </p>
            ) : null}
            <button
              type="button"
              className="mt-4 h-10 w-full rounded-[9px] bg-[#5b5bea] text-[13px] font-medium text-white"
            >
              下一步
            </button>
          </div>
        ) : (
          <div className="min-h-[300px] px-5 py-6">
            <h1 className="text-[18px] font-semibold">首页</h1>
            <p className="mt-1 text-[12px] text-muted-foreground">
              欢迎回来，小江
            </p>
            <div className="mt-4 h-16 rounded-[10px] bg-gradient-to-br from-[#f0f0fe] to-[#f9f9ff]" />
            <div className="mt-3 h-2.5 w-[70%] rounded bg-[#f2f4f5]" />
            <div className="mt-2 h-2.5 w-[52%] rounded bg-[#f2f4f5]" />
          </div>
        )}
      </div>
    </div>
  )
}

const Field = ({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) => (
  <div className="mt-3">
    <div className="mb-1 text-[11.5px] text-muted-foreground">{label}</div>
    {children}
  </div>
)

const Target = ({
  element,
  selected,
  orphan,
  onSelect,
  className,
  children,
}: {
  element?: ProtoElement
  selected: boolean
  orphan?: boolean
  onSelect: (id: string) => void
  className?: string
  children: React.ReactNode
}) => {
  if (!element) return <div className={className}>{children}</div>
  return (
    <button
      type="button"
      onClick={() => onSelect(element.id)}
      className={cn(
        "w-full rounded-md text-left transition-shadow",
        selected && "ring-2 ring-foreground/40",
        orphan && "outline outline-1 outline-offset-2 outline-destructive/50",
        className
      )}
      aria-pressed={selected}
      aria-label={element.name}
    >
      {children}
    </button>
  )
}

const LoginMock = ({
  byId,
  selectedElementId,
  showError,
  onSelect,
}: {
  byId: (id: string) => ProtoElement | undefined
  selectedElementId: string | null
  showError: boolean
  onSelect: (id: string) => void
}) => {
  const title = byId("el-h1")
  const phone = byId("el-phone")
  const code = byId("el-code")
  const ttl = byId("el-ttl")
  const tip = byId("el-tip")
  const btn = byId("el-btn")
  const agree = byId("el-agree")

  return (
    <div className="min-h-[300px] px-5 py-6">
      <Target
        element={title}
        selected={selectedElementId === "el-h1"}
        orphan={!title?.docClauseId}
        onSelect={onSelect}
      >
        <h1
          className="text-[18px] font-semibold"
          style={{ fontSize: title?.props.fontsize ?? 18 }}
        >
          {title?.props.text ?? "登录"}
        </h1>
      </Target>
      <p className="mt-1 text-[12px] text-muted-foreground">
        欢迎回来，请使用手机号登录
      </p>
      <Field label="手机号">
        <Target
          element={phone}
          selected={selectedElementId === "el-phone"}
          onSelect={onSelect}
        >
          <div
            className="rounded-[9px] bg-[#f6f6f7] px-3 py-2.5 text-[12.5px] text-muted-foreground"
            style={{ borderRadius: phone?.props.radius ?? 9 }}
          >
            {phone?.props.text ?? "请输入 11 位手机号"}
          </div>
        </Target>
      </Field>
      <Field label="验证码">
        <div
          className="flex items-center justify-between gap-2 rounded-[9px] bg-[#f6f6f7] px-3 py-2.5 text-[12.5px]"
          style={{ borderRadius: code?.props.radius ?? 9 }}
        >
          <Target
            element={code}
            selected={selectedElementId === "el-code"}
            onSelect={onSelect}
            className="min-w-0 flex-1"
          >
            <span className="block text-muted-foreground">
              {code?.props.text ?? "6 位数字"}
            </span>
          </Target>
          <Target
            element={ttl}
            selected={selectedElementId === "el-ttl"}
            orphan={!ttl?.docClauseId}
            onSelect={onSelect}
            className="w-auto shrink-0"
          >
            <span
              className="text-[11px] font-semibold"
              style={{
                color: ttl?.props.color ?? "#5b5bea",
                fontSize: ttl?.props.fontsize ?? 11,
              }}
            >
              {ttl?.props.text ?? "获取验证码 · 60s"}
            </span>
          </Target>
        </div>
      </Field>
      {showError ? (
        <Target
          element={tip}
          selected={selectedElementId === "el-tip"}
          onSelect={onSelect}
          className="mt-2"
        >
          <p
            className="text-[12px]"
            style={{ color: tip?.props.color ?? "#e05252" }}
          >
            {tip?.props.text ?? "验证码已过期，请重新获取"}
          </p>
        </Target>
      ) : (
        <div className="mt-2 h-4" />
      )}
      <Target
        element={btn}
        selected={selectedElementId === "el-btn"}
        onSelect={onSelect}
        className="mt-3"
      >
        <div
          className="grid h-10 place-items-center text-[13px] font-medium text-white"
          style={{
            background: btn?.props.background ?? "#5b5bea",
            borderRadius: btn?.props.radius ?? 9,
            opacity: btn?.props.disabled ? 0.45 : 1,
            height: btn?.props.height ?? 40,
          }}
        >
          {btn?.props.text ?? "登录"}
        </div>
      </Target>
      <Target
        element={agree}
        selected={selectedElementId === "el-agree"}
        orphan={!agree?.docClauseId}
        onSelect={onSelect}
        className="mt-4"
      >
        <p className="text-center text-[11px] text-muted-foreground">
          {agree?.props.text ?? "登录即代表同意《用户协议》"}
        </p>
      </Target>
    </div>
  )
}
