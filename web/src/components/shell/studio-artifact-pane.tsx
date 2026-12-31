"use client"

import { useMemo } from "react"
import { StudioArtifacts } from "@/components/studio/artifacts"
import type { ArtifactSaveInput } from "@/components/studio/artifacts/types"
import type { ConversationArtifactsSlot } from "@/components/studio/conversation/types"
import type { ReaderArtifactsSlot } from "@/components/studio/tracking/types"
import { useArtifact } from "@/lib/studio/client"
import type { StudioClient } from "@/lib/studio/client"
import { artifactPreviewUrl } from "@/lib/studio/wiring"

// 作品区装配：根据插槽当前选中的成果拉取详情并渲染 A12。
// 选中状态由上游组件持有，本组件只做数据装配，不复制状态。

type StudioArtifactPaneProps = {
  slot: ConversationArtifactsSlot | ReaderArtifactsSlot
  client: StudioClient
  onSaveDocument?: (input: ArtifactSaveInput) => Promise<void> | void
}

export const StudioArtifactPane = ({
  slot,
  client,
  onSaveDocument,
}: StudioArtifactPaneProps) => {
  const artifactId = slot.selectedRef ? slot.selectedRef.artifactId : undefined
  const detail = useArtifact(client, artifactId)
  const previewUrl = useMemo(() => {
    if (!slot.selectedRef) return null
    if (slot.selectedRef.kind !== "prototype") return null
    return artifactPreviewUrl(client, slot.selectedRef.artifactId)
  }, [client, slot.selectedRef])

  const detailError = detail.error
    ? {
        code: "ARTIFACT_LOAD_FAILED",
        message: detail.error.message || "成果加载失败",
        retryable: true,
        currentRevision: null,
      }
    : null

  return (
    <StudioArtifacts
      mode={slot.mode}
      needId={slot.needId}
      selectedRef={slot.selectedRef}
      visibleRefs={slot.visibleRefs}
      job={"job" in slot ? slot.job : undefined}
      onSelect={slot.onSelect}
      onClose={slot.onClose}
      onStop={slot.onStop ?? (() => {})}
      onSave={
        slot.mode === "author" && onSaveDocument
          ? onSaveDocument
          : undefined
      }
      onDirtyChange={"onDirtyChange" in slot ? slot.onDirtyChange : undefined}
      artifactDetail={detail.data ?? null}
      previewUrl={previewUrl}
      detailLoading={detail.loading}
      detailError={detailError}
      onRetry={detail.reload}
      revision={"revision" in slot ? slot.revision : undefined}
    />
  )
}
