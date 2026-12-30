import { describe, expect, it } from "vitest"
import type { ArtifactDetail, ArtifactRef, JobView } from "@/lib/studio/generated"
import {
  clampWidthPercent,
  evaluateArtifactSwitch,
  findRefById,
  isConflictCode,
  isEditable,
  isJobActive,
  isSafePreviewUrl,
  kindsAvailable,
  latestRefForKind,
  nextArtifactForKind,
  normalizeSaveError,
  nudgeWidth,
  previewBlockReason,
  refLabel,
  shouldForkSave,
  statusLabel,
  stepKindLabel,
  versionOptions,
  widthPercentFromPointer,
} from "@/components/studio/artifacts/artifact-logic"

const baseRef = {
  needId: "n_1",
  snapshotId: "00000000-0000-4000-8000-000000000001",
  origin: "od" as const,
  createdAt: "2026-12-30T02:00:00Z",
  createdBy: "alice",
}

const protoV1: ArtifactRef = {
  ...baseRef,
  artifactId: "aaaaaaaa-0000-4000-8000-000000000001",
  kind: "prototype",
  version: 1,
}

const protoV2: ArtifactRef = {
  ...baseRef,
  artifactId: "aaaaaaaa-0000-4000-8000-000000000002",
  kind: "prototype",
  version: 2,
}

const docV1: ArtifactRef = {
  ...baseRef,
  artifactId: "bbbbbbbb-0000-4000-8000-000000000001",
  kind: "document",
  version: 1,
  sourceProtoId: protoV1.artifactId,
  origin: "generated",
}

const detail = (ref: ArtifactRef, extra: Partial<ArtifactDetail> = {}): ArtifactDetail => ({
  ...ref,
  ...extra,
})

const job = (extra: Partial<JobView> = {}): JobView => ({
  jobId: "65717d46-3b07-4c99-810d-3da4935da61d",
  threadId: "cdce21e1-6add-4cf8-bdac-d94b7a04177e",
  messageId: "51da55a8-8b49-41fa-ac75-1cc32c234450",
  attempt: 1,
  status: "running",
  latestSeq: 1,
  revision: 1,
  ...extra,
})

describe("artifact labels and selection", () => {
  it("labels kinds and refs with version", () => {
    expect(refLabel(protoV2)).toBe("交互原型 V2")
    expect(refLabel(docV1)).toBe("需求规格说明书 V1")
  })

  it("lists kinds in prototype then document order when present", () => {
    expect(kindsAvailable([docV1, protoV1])).toEqual(["prototype", "document"])
    expect(kindsAvailable([docV1])).toEqual(["document"])
    expect(kindsAvailable([])).toEqual([])
  })

  it("returns versions of one kind sorted ascending without duplicates", () => {
    const dup = { ...protoV2 }
    const options = versionOptions([protoV2, docV1, protoV1, dup], "prototype")
    expect(options.map((r) => r.artifactId)).toEqual([
      protoV1.artifactId,
      protoV2.artifactId,
    ])
    expect(versionOptions([protoV1, protoV2], "document")).toEqual([])
  })

  it("chooses the latest ref for a kind and next kind", () => {
    expect(latestRefForKind([protoV1, protoV2, docV1], "prototype")).toBe(protoV2)
    expect(latestRefForKind([docV1], "prototype")).toBeNull()
    const refs = [protoV1, protoV2, docV1]
    expect(nextArtifactForKind(refs, "prototype", "document")).toBe(docV1)
    expect(nextArtifactForKind(refs, "document", "prototype")).toBe(protoV2)
    expect(nextArtifactForKind([protoV1], "prototype", "document")).toBeNull()
    expect(findRefById(refs, docV1.artifactId)).toBe(docV1)
    expect(findRefById(refs, "missing")).toBeNull()
  })
})

describe("artifact edit permissions", () => {
  it("allows editing only documents in author mode", () => {
    expect(isEditable("author", docV1)).toBe(true)
    expect(isEditable("author", protoV1)).toBe(false)
    expect(isEditable("author", null)).toBe(false)
    expect(isEditable("reader", docV1)).toBe(false)
  })

  it("forces historical document saves to fork", () => {
    expect(shouldForkSave(docV1, [docV1])).toBe(false)
    expect(shouldForkSave(protoV1, [protoV1, protoV2, docV1])).toBe(true)
    expect(shouldForkSave(docV1, [])).toBe(false)
  })
})

describe("artifact switch guard", () => {
  it("selects directly when not editing or unchanged", () => {
    expect(
      evaluateArtifactSwitch({
        selectedRef: protoV2,
        targetRef: protoV1,
        editing: false,
        markdown: "changed",
        savedMarkdown: "original",
      })
    ).toEqual({ action: "select", targetRef: protoV1 })
    expect(
      evaluateArtifactSwitch({
        selectedRef: docV1,
        targetRef: protoV1,
        editing: true,
        markdown: "same",
        savedMarkdown: "same",
      })
    ).toEqual({ action: "select", targetRef: protoV1 })
    expect(
      evaluateArtifactSwitch({
        selectedRef: docV1,
        targetRef: docV1,
        editing: true,
        markdown: "changed",
        savedMarkdown: "original",
      })
    ).toEqual({ action: "select", targetRef: docV1 })
  })

  it("asks confirmation before discarding unsaved edits on history switch", () => {
    const result = evaluateArtifactSwitch({
      selectedRef: docV1,
      targetRef: protoV1,
      editing: true,
      markdown: "changed",
      savedMarkdown: "original",
    })
    expect(result).toEqual({ action: "confirm", targetRef: protoV1 })
  })
})

describe("preview isolation", () => {
  it("accepts relative and http(s) preview urls only", () => {
    expect(isSafePreviewUrl("/studio/artifacts/a/preview")).toBe(true)
    expect(isSafePreviewUrl("https://preview.example.invalid/a")).toBe(true)
    expect(isSafePreviewUrl("http://127.0.0.1:9100/a")).toBe(true)
    expect(isSafePreviewUrl("javascript:alert(1)")).toBe(false)
    expect(isSafePreviewUrl("data:text/html,<script>")).toBe(false)
    expect(isSafePreviewUrl("blob:https://example.invalid/x")).toBe(false)
    expect(isSafePreviewUrl("//evil.example/x")).toBe(false)
    expect(isSafePreviewUrl("  ")).toBe(false)
    expect(isSafePreviewUrl(null)).toBe(false)
  })

  it("explains why a prototype preview cannot be shown", () => {
    const protoDetail = detail(protoV1, { previewAvailable: true })
    expect(
      previewBlockReason(protoV1, protoDetail, "/studio/artifacts/a/preview")
    ).toBeNull()
    expect(
      previewBlockReason(protoV1, protoDetail, "javascript:alert(1)")
    ).toBe("preview_url_unsafe")
    expect(
      previewBlockReason(protoV1, detail(protoV1, { previewAvailable: false }), "/p")
    ).toBe("preview_unavailable")
    expect(previewBlockReason(protoV1, null, "/p")).toBe("detail_missing")
    expect(previewBlockReason(docV1, detail(docV1), "/p")).toBe("not_prototype")
  })
})

describe("resize helpers", () => {
  it("clamps width percent", () => {
    expect(clampWidthPercent(10)).toBe(32)
    expect(clampWidthPercent(95)).toBe(78)
    expect(clampWidthPercent(62)).toBe(62)
    expect(clampWidthPercent(Number.NaN, 30, 70)).toBe(62)
  })

  it("computes right-panel width from pointer and nudges by keyboard", () => {
    expect(
      widthPercentFromPointer({
        clientX: 380,
        containerLeft: 0,
        containerWidth: 1000,
      })
    ).toBe(62)
    expect(
      widthPercentFromPointer({
        clientX: 590,
        containerLeft: 0,
        containerWidth: 1000,
      })
    ).toBe(41)
    expect(
      widthPercentFromPointer({
        clientX: 0,
        containerLeft: 0,
        containerWidth: 0,
      })
    ).toBeNull()
    expect(nudgeWidth(62, -2)).toBe(60)
    expect(nudgeWidth(32, -2)).toBe(32)
    expect(nudgeWidth(78, 2)).toBe(78)
  })
})

describe("job and save error helpers", () => {
  it("identifies active jobs and labels statuses", () => {
    expect(isJobActive(job({ status: "queued" }))).toBe(true)
    expect(isJobActive(job({ status: "running" }))).toBe(true)
    expect(isJobActive(job({ status: "canceling" }))).toBe(true)
    expect(isJobActive(job({ status: "reconciling" }))).toBe(true)
    expect(isJobActive(job({ status: "succeeded" }))).toBe(false)
    expect(isJobActive(job({ status: "partial" }))).toBe(false)
    expect(isJobActive(null)).toBe(false)
    expect(statusLabel("queued")).toBe("排队中")
    expect(statusLabel("running")).toBe("生成中")
    expect(statusLabel("partial")).toBe("部分完成")
    expect(statusLabel("needs_input")).toBe("需要确认")
    expect(stepKindLabel("prototype")).toBe("绘制原型")
    expect(stepKindLabel("document")).toBe("编写文档")
    expect(stepKindLabel("custom_step")).toBe("custom_step")
  })

  it("normalizes structured save errors and detects conflicts", () => {
    const conflict = normalizeSaveError({
      code: "REVISION_CONFLICT",
      message: "版本已更新",
      currentRevision: 4,
    })
    expect(conflict).toEqual({
      code: "REVISION_CONFLICT",
      message: "版本已更新",
      retryable: false,
      currentRevision: 4,
    })
    expect(isConflictCode(conflict.code)).toBe(true)
    expect(isConflictCode("JOB_ACTIVE")).toBe(true)
    expect(isConflictCode("BASE_MISMATCH")).toBe(true)
    expect(isConflictCode("INVALID_INPUT")).toBe(false)
    const generic = normalizeSaveError(new Error("网络错误"))
    expect(generic).toEqual({
      code: "UNKNOWN",
      message: "网络错误",
      retryable: true,
      currentRevision: null,
    })
  })
})
