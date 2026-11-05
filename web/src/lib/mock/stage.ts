import type {
  MockDb,
  NeedPipelineState,
  NextAction,
  StageIndex,
} from "./types"
import { STAGES } from "./types"

export const emptyNeedState = (): NeedPipelineState => ({
  protoReady: false,
  protoFinal: false,
  docReady: false,
  pkgReady: false,
  changes: [],
})

export const getNeedState = (
  needId: string,
  db: MockDb
): NeedPipelineState => {
  const existing = db.needStates[needId]
  if (existing) return existing
  const created = emptyNeedState()
  db.needStates[needId] = created
  return created
}

/** Aligns with prototype `stageOf` — each need uses its own pipeline flags. */
export const computeStage = (needId: string, db: MockDb): StageIndex => {
  const state = getNeedState(needId, db)
  if (state.pkgReady) return 4
  if (state.docReady) return 3
  if (state.protoFinal || state.protoReady) return 2

  const need = db.needs.find((item) => item.id === needId)
  if (!need) return 0

  const hasDecision = !!(need.chatId && db.decisions[need.chatId])
  if (!hasDecision) return 0
  return need.stage
}

/** Aligns with prototype `nextAction`. */
export const nextAction = (needId: string, db: MockDb): NextAction => {
  const state = getNeedState(needId, db)
  const need = db.needs.find((item) => item.id === needId)
  const hasDecision = !!(need?.chatId && db.decisions[need.chatId])

  if (!hasDecision) {
    return { label: "聊出结论", act: "go-ws", needId }
  }
  if (!state.protoReady) {
    return { label: "生成原型", act: "gen-proto", needId }
  }
  if (!state.protoFinal) {
    return { label: "定稿", act: "finalize", needId }
  }
  if (need && !need.ui) {
    return { label: "关联 UI 定稿", act: "ui-link", needId }
  }
  if (!state.docReady) {
    return { label: "生成需求文档", act: "gen-doc", needId }
  }
  if (need?.tracking && !need.tracking.ready) {
    return { label: "生成埋点需求", act: "trk-gen", needId }
  }
  if (!state.pkgReady) {
    return { label: "打包交付", act: "pack", needId }
  }
  return { label: "已交付", act: "", needId, disabled: true }
}

export const stageLabel = (stage: StageIndex): string => STAGES[stage]
