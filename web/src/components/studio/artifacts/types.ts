import type {
  ArtifactDetail,
  ArtifactRef,
  JobView,
  SaveDocument,
} from "@/lib/studio/generated"
import type { SaveErrorView } from "@/components/studio/artifacts/artifact-logic"

export type ArtifactSaveInput = Omit<SaveDocument, "threadId">

export type StudioArtifactsProps = {
  mode: "author" | "reader"
  needId: string
  selectedRef: ArtifactRef | null
  visibleRefs: ArtifactRef[]
  job?: JobView | null
  onSelect: (ref: ArtifactRef) => void
  onClose: () => void
  onStop: () => void
  onSave?: (input: ArtifactSaveInput) => Promise<void> | void
  onDirtyChange?: (dirty: boolean) => void
  artifactDetail?: ArtifactDetail | null
  previewUrl?: string | null
  detailLoading?: boolean
  detailError?: SaveErrorView | null
  onRetry?: () => void
  onReloadLatest?: () => void
  revision?: number
  initialWidthPercent?: number
  onWidthChange?: (percent: number) => void
  className?: string
}
