import React from "react"
import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import type { ArtifactDetail, ArtifactRef, JobView } from "@/lib/studio/generated"
import {
  ArtifactConflictBanner,
  ArtifactDocumentEditor,
  ArtifactSwitchGuard,
  StudioArtifacts,
  type StudioArtifactsProps,
} from "@/components/studio/artifacts"

const baseRef = {
  needId: "n_1",
  snapshotId: "00000000-0000-4000-8000-000000000001",
  createdAt: "2026-12-30T02:00:00Z",
  createdBy: "alice",
}

const protoV1: ArtifactRef = {
  ...baseRef,
  artifactId: "aaaaaaaa-0000-4000-8000-000000000001",
  kind: "prototype",
  version: 1,
  origin: "od",
}

const protoV2: ArtifactRef = {
  ...baseRef,
  artifactId: "aaaaaaaa-0000-4000-8000-000000000002",
  kind: "prototype",
  version: 2,
  origin: "od",
}

const docV1: ArtifactRef = {
  ...baseRef,
  artifactId: "bbbbbbbb-0000-4000-8000-000000000001",
  kind: "document",
  version: 1,
  origin: "generated",
  sourceProtoId: protoV1.artifactId,
}

const docV2: ArtifactRef = {
  ...baseRef,
  artifactId: "bbbbbbbb-0000-4000-8000-000000000002",
  kind: "document",
  version: 2,
  origin: "manual",
  sourceProtoId: protoV1.artifactId,
}

const protoDetail: ArtifactDetail = {
  ...protoV1,
  entry: "index.html",
  byteLength: 1024,
  previewAvailable: true,
}

const docDetail: ArtifactDetail = {
  ...docV1,
  markdown: "# 会员定级\n\n- 存量不变\n\n| 列A | 列B |\n| --- | --- |\n| 1 | 2 |",
  gaps: [
    { code: "RULE_CONFLICT", message: "负资产规则冲突", blocking: true },
    { code: "PENDING_RULE", message: "短信通知待确认", blocking: false },
  ],
}

const job = (extra: Partial<JobView> = {}): JobView => ({
  jobId: "65717d46-3b07-4c99-810d-3da4935da61d",
  threadId: "cdce21e1-6add-4cf8-bdac-d94b7a04177e",
  messageId: "51da55a8-8b49-41fa-ac75-1cc32c234450",
  attempt: 1,
  status: "running",
  latestSeq: 3,
  revision: 2,
  steps: [
    { stepId: "p1", kind: "prototype", status: "running", attempt: 1 },
  ],
  ...extra,
})

const baseProps = (): StudioArtifactsProps => ({
  mode: "author",
  needId: "n_1",
  selectedRef: protoV1,
  visibleRefs: [protoV1, protoV2, docV1],
  onSelect: vi.fn(),
  onClose: vi.fn(),
  onStop: vi.fn(),
  onSave: vi.fn(),
  onDirtyChange: vi.fn(),
  artifactDetail: protoDetail,
  previewUrl: "/api/v1/studio/artifacts/aaaaaaaa-0000-4000-8000-000000000001/preview",
  revision: 2,
})

describe("StudioArtifacts", () => {
  it("renders isolated prototype preview with sandbox allow-scripts only", () => {
    const html = renderToStaticMarkup(<StudioArtifacts {...baseProps()} />)
    expect(html).toContain('data-testid="studio-artifacts"')
    expect(html).toContain('data-testid="studio-preview-frame"')
    expect(html).toContain('sandbox="allow-scripts"')
    expect(html).not.toContain("allow-same-origin")
    expect(html).not.toContain("allow-top-navigation")
    expect(html).not.toContain("allow-popups")
    expect(html).toMatch(/referrerpolicy="no-referrer"/i)
    expect(html).toContain(
      '/api/v1/studio/artifacts/aaaaaaaa-0000-4000-8000-000000000001/preview'
    )
    expect(html).toContain('aria-label="作品"')
    expect(html).toContain('aria-label="版本"')
    expect(html).toContain('aria-label="关闭预览"')
    expect(html).toContain('aria-label="调整作品区宽度"')
  })

  it("shows a reason instead of an iframe when preview is unsafe or unavailable", () => {
    const unsafe = renderToStaticMarkup(
      <StudioArtifacts
        {...baseProps()}
        previewUrl="javascript:alert(1)"
      />
    )
    expect(unsafe).not.toContain("<iframe")
    expect(unsafe).toContain("预览不可用")

    const unavailable = renderToStaticMarkup(
      <StudioArtifacts
        {...baseProps()}
        artifactDetail={{ ...protoDetail, previewAvailable: false }}
        previewUrl={null}
      />
    )
    expect(unavailable).not.toContain("<iframe")
    expect(unavailable).toContain("预览不可用")
  })

  it("renders document markdown read-only and marks historical version without changing head", () => {
    const html = renderToStaticMarkup(
      <StudioArtifacts
        {...baseProps()}
        selectedRef={docV1}
        visibleRefs={[protoV1, docV1, docV2]}
        artifactDetail={docDetail}
      />
    )
    expect(html).toContain("会员定级")
    expect(html).toContain("<table")
    expect(html).toContain("正在查看历史版本")
    expect(html).toContain("最新版本 V2")
    expect(html).toContain("负资产规则冲突")
    expect(html).toContain("短信通知待确认")
    expect(html).toContain("来源：交互原型 V1")
    expect(html).toContain('aria-label="编辑文档"')
    expect(html).not.toContain("<textarea")
  })

  it("disables editing and ignores save in reader mode", () => {
    const html = renderToStaticMarkup(
      <StudioArtifacts
        {...baseProps()}
        mode="reader"
        selectedRef={docV2}
        visibleRefs={[protoV1, docV1, docV2]}
        artifactDetail={{ ...docDetail, ...docV2 }}
      />
    )
    expect(html).toContain('data-mode="reader"')
    expect(html).toContain("会员定级")
    expect(html).not.toContain('aria-label="编辑文档"')
    expect(html).not.toContain('aria-label="保存"')
    expect(html).not.toContain("<textarea")
  })

  it("renders stale reasons, independent document source and escaping of raw html", () => {
    const html = renderToStaticMarkup(
      <StudioArtifacts
        {...baseProps()}
        selectedRef={docV1}
        visibleRefs={[docV1, docV2]}
        artifactDetail={{
          ...docDetail,
          sourceProtoId: null,
          staleReasons: ["BUSINESS_RULE_CHANGED"],
          markdown: "# 标题\n\n<script>alert(1)</script> [x](javascript:alert(1))",
        }}
      />
    )
    expect(html).toContain("独立文档（无原型依据）")
    expect(html).toContain("BUSINESS_RULE_CHANGED")
    expect(html).not.toContain("<script>alert(1)</script>")
    expect(html).not.toContain('href="javascript:')
  })

  it("shows active job status with stop button and queued withdraw button", () => {
    const running = renderToStaticMarkup(
      <StudioArtifacts {...baseProps()} job={job()} />
    )
    expect(running).toContain('data-testid="artifact-job-status"')
    expect(running).toContain("生成中")
    expect(running).toContain('aria-label="停止"')

    const queued = renderToStaticMarkup(
      <StudioArtifacts {...baseProps()} job={job({ status: "queued" })} />
    )
    expect(queued).toContain("排队中")
    expect(queued).toContain('aria-label="撤回"')
  })

  it("renders loading, error, retry and empty selection states", () => {
    const loading = renderToStaticMarkup(
      <StudioArtifacts
        {...baseProps()}
        artifactDetail={null}
        detailLoading={true}
      />
    )
    expect(loading).toContain("加载中")

    const errored = renderToStaticMarkup(
      <StudioArtifacts
        {...baseProps()}
        artifactDetail={null}
        detailError={{
          code: "NOT_FOUND",
          message: "成果不存在",
          retryable: true,
          currentRevision: null,
        }}
        onRetry={vi.fn()}
      />
    )
    expect(errored).toContain("成果不存在")
    expect(errored).toContain("重试")

    const empty = renderToStaticMarkup(
      <StudioArtifacts {...baseProps()} selectedRef={null} artifactDetail={null} />
    )
    expect(empty).toContain("选择作品查看")
  })

  it("renders document editor with local value and explicit save", () => {
    const html = renderToStaticMarkup(
      <ArtifactDocumentEditor
        markdown={"# 草稿正文\n\n本地修改"}
        saving={false}
        canSave={true}
        onChange={vi.fn()}
        onSave={vi.fn()}
        onCancel={vi.fn()}
      />
    )
    expect(html).toContain("<textarea")
    expect(html).toContain('aria-label="编辑文档"')
    expect(html).toContain("本地修改")
    expect(html).toContain('aria-label="保存"')
    expect(html).toContain('aria-label="取消编辑"')
  })

  it("keeps local text and offers fork or reload on save conflict", () => {
    const html = renderToStaticMarkup(
      <ArtifactConflictBanner
        error={{
          code: "REVISION_CONFLICT",
          message: "版本已被更新",
          retryable: false,
          currentRevision: 5,
        }}
        canFork={true}
        canReload={true}
        onFork={vi.fn()}
        onReload={vi.fn()}
        onKeepEditing={vi.fn()}
      />
    )
    expect(html).toContain("版本已被更新")
    expect(html).toContain("另存为新版本")
    expect(html).toContain("重新加载最新版本")
    expect(html).toContain("继续编辑")
  })

  it("renders unsaved guard dialog with keep editing and discard actions", () => {
    const html = renderToStaticMarkup(
      <ArtifactSwitchGuard
        targetLabel="交互原型 V1"
        onKeepEditing={vi.fn()}
        onDiscardAndSwitch={vi.fn()}
      />
    )
    expect(html).toContain("有未保存的修改")
    expect(html).toContain("交互原型 V1")
    expect(html).toContain("继续编辑")
    expect(html).toContain("放弃修改并切换")
  })
})
