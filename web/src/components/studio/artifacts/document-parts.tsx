"use client"

import { Button } from "@/components/ui/button"
import type { SaveErrorView } from "@/components/studio/artifacts/artifact-logic"

export const ArtifactDocumentEditor = ({
  markdown,
  saving,
  canSave,
  onChange,
  onSave,
  onCancel,
}: {
  markdown: string
  saving: boolean
  canSave: boolean
  onChange: (value: string) => void
  onSave: () => void
  onCancel: () => void
}) => (
  <div className="flex h-full min-h-0 flex-col gap-3">
    <div className="flex items-center justify-end gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label="取消编辑"
        disabled={saving}
        onClick={onCancel}
      >
        取消编辑
      </Button>
      <Button
        type="button"
        size="sm"
        aria-label="保存"
        disabled={saving || !canSave || !markdown.trim()}
        onClick={onSave}
      >
        {saving ? "保存中…" : "保存"}
      </Button>
    </div>
    <textarea
      aria-label="编辑文档"
      value={markdown}
      onChange={(event) => onChange(event.target.value)}
      className="min-h-[320px] w-full flex-1 resize-none rounded-[11px] border border-border bg-white p-6 text-sm leading-relaxed outline-none focus-visible:border-primary"
    />
  </div>
)

export const ArtifactConflictBanner = ({
  error,
  canFork,
  canReload,
  onFork,
  onReload,
  onKeepEditing,
}: {
  error: SaveErrorView
  canFork: boolean
  canReload: boolean
  onFork: () => void
  onReload: () => void
  onKeepEditing: () => void
}) => (
  <div
    role="alert"
    data-testid="artifact-conflict"
    className="mb-3 rounded-[11px] border border-warning/30 bg-warning/10 p-3 text-[13px] text-foreground"
  >
    <p className="font-medium">保存未完成：{error.message}</p>
    <p className="mt-1 text-muted-foreground">
      本地修改已保留，请选择另存为新版本或重新加载最新版本。
    </p>
    <div className="mt-2 flex flex-wrap gap-2">
      {canFork ? (
        <Button type="button" size="sm" onClick={onFork}>
          另存为新版本
        </Button>
      ) : null}
      {canReload ? (
        <Button type="button" size="sm" variant="outline" onClick={onReload}>
          重新加载最新版本
        </Button>
      ) : null}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        onClick={onKeepEditing}
      >
        继续编辑
      </Button>
    </div>
  </div>
)

export const ArtifactSwitchGuard = ({
  targetLabel,
  onKeepEditing,
  onDiscardAndSwitch,
}: {
  targetLabel: string
  onKeepEditing: () => void
  onDiscardAndSwitch: () => void
}) => (
  <div
    role="dialog"
    aria-modal="true"
    aria-label="有未保存的修改"
    data-testid="artifact-switch-guard"
    className="absolute inset-0 z-20 flex items-center justify-center bg-foreground/20 p-4"
  >
    <div className="w-full max-w-[420px] rounded-[16px] border border-border bg-card p-5 shadow-xl">
      <h3 className="text-base font-semibold">有未保存的修改</h3>
      <p className="mt-2 text-sm text-muted-foreground">
        切换到「{targetLabel}」会丢失当前本地编辑内容。请确认是否继续。
      </p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onKeepEditing}
        >
          继续编辑
        </Button>
        <Button type="button" size="sm" onClick={onDiscardAndSwitch}>
          放弃修改并切换
        </Button>
      </div>
    </div>
  </div>
)
