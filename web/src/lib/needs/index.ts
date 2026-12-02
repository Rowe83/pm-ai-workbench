export {
  finalizeProtoApi,
  generateProto,
  getNeed,
  getNeedDecision,
  getProto,
  getProtoPreflight,
  listNeedMessages,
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
export type * from "./types"
