export {
  deleteNeed,
  finalizeProtoApi,
  generateProto,
  getNeed,
  getNeedDecision,
  getProto,
  getProtoPreflight,
  listNeedLibraryRefs,
  listNeedMessages,
  listNeeds,
  patchProto,
  patchProtoNl,
  postNeedMessage,
  treePatchProto,
  undoProto,
} from "./client"
export { streamDocDraft } from "./doc-stream"
export type { DocStreamHandlers } from "./doc-stream"
export { gapLabel, readDocMessageMeta } from "./doc-gaps"
export { pickLatestDocMessage } from "./latest-doc"
export type { DocSourceMessage, LatestDocDraft } from "./latest-doc"
export {
  apiNeedToRow,
  formatRowUpdatedAt,
  mergeMakeListRows,
  mockNeedToRow,
} from "./make-list-rows"
export type { MakeListRow, MergeMakeListOptions } from "./make-list-rows"
export type * from "./types"
