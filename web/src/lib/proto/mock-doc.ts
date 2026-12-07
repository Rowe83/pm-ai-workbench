import { getNeedState, mockDb } from "@/lib/mock"
import type { ProtoDocument, ProtoElement } from "./types"

const PAGE_IDS = ["page-login", "page-code", "page-home"] as const

const ROLE_BY_ID: Record<string, ProtoElement["role"]> = {
  "el-h1": "title",
  "el-phone": "input",
  "el-code": "input",
  "el-ttl": "tip",
  "el-btn": "button",
  "el-tip": "tip",
  "el-agree": "link",
}

const DEFAULT_PROPS: Record<string, ProtoElement["props"]> = {
  "el-h1": { text: "登录", fontsize: 18 },
  "el-phone": { text: "请输入 11 位手机号", radius: 9 },
  "el-code": { text: "6 位数字", radius: 9 },
  "el-ttl": { text: "获取验证码 · 60s", color: "#5b5bea", fontsize: 11 },
  "el-btn": { text: "登录", background: "#5b5bea", radius: 9 },
  "el-tip": { text: "验证码已过期，请重新获取", color: "#e05252" },
  "el-agree": { text: "登录即代表同意《用户协议》" },
}

/** Build a mutable ProtoDocument from Wave U mock store for a need. */
export const buildProtoDocument = (needId: string): ProtoDocument | null => {
  const state = getNeedState(needId, mockDb)
  if (!state.protoReady) return null

  const pages = mockDb.proto.pages.map((name, index) => ({
    id: PAGE_IDS[index] ?? `page-${index}`,
    name,
    order: index,
  }))

  const elements: ProtoElement[] = mockDb.proto.elements.map((item) => ({
    id: item.id,
    pageId: "page-login",
    name: item.name,
    role: ROLE_BY_ID[item.id] ?? "other",
    docClauseId: item.doc,
    note: item.note,
    props: { ...(DEFAULT_PROPS[item.id] ?? {}) },
  }))

  const changes =
    state.changes.length > 0
      ? state.changes.map((change) => ({
          id: change.id,
          text: change.text,
          kind: change.kind,
          scope: change.scope,
          source: "system" as const,
          at: change.time,
          by: change.by,
        }))
      : [
          {
            id: "c1",
            text: "生成第一版原型（探索稿）",
            kind: "生成",
            scope: "全局 · 3 屏",
            source: "system" as const,
            at: "昨天",
            by: "系统",
          },
        ]

  return {
    needId,
    version: mockDb.needChats[needId]?.version || 1,
    status: state.protoFinal ? "final" : "explore",
    fidelity: "L2",
    viewport: { w: 375, h: 600 },
    pages,
    elements,
    changes,
  }
}

export const orphanCount = (doc: ProtoDocument): number =>
  doc.elements.filter((element) => !element.docClauseId).length
