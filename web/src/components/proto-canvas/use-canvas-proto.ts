"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ApiError } from "@/lib/api"
import {
  finalizeProtoApi,
  getNeed,
  getProto,
  patchProto,
  patchProtoNl,
  treePatchProto,
  undoProto,
} from "@/lib/needs"
import type { NeedApi } from "@/lib/needs"
import { appToast } from "@/components/shell/app-toast"
import {
  buildProtoDocument,
  normalizeApiProtoDocument,
  type ProtoDocument,
} from "@/lib/proto"

export type CanvasProtoPhase =
  | "loading"
  | "api_missing_proto"
  | "api_proto_load_error"
  | "need_load_error"
  | "mock_missing"
  | "ready"

export const useCanvasProto = (needId: string) => {
  const [phase, setPhase] = useState<CanvasProtoPhase>("loading")
  const [apiMode, setApiMode] = useState(false)
  const [needApi, setNeedApi] = useState<NeedApi | null>(null)
  const [doc, setDoc] = useState<ProtoDocument | null>(null)
  const patchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const docRef = useRef<ProtoDocument | null>(null)

  useEffect(() => {
    docRef.current = doc
  }, [doc])

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      setPhase("loading")
      setApiMode(false)
      setNeedApi(null)
      setDoc(null)

      try {
        const need = await getNeed(needId)
        if (cancelled) return
        setNeedApi(need)
        setApiMode(true)
      } catch (error) {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 404) {
          const mockDoc = buildProtoDocument(needId)
          if (!mockDoc) {
            setPhase("mock_missing")
            return
          }
          setApiMode(false)
          setDoc(mockDoc)
          setPhase("ready")
          return
        }
        setPhase("need_load_error")
        return
      }

      try {
        const proto = await getProto(needId)
        if (cancelled) return
        const normalized = normalizeApiProtoDocument(
          needId,
          proto.status,
          proto.version,
          proto.document
        )
        setDoc(normalized)
        setPhase("ready")
      } catch (error) {
        if (cancelled) return
        if (
          error instanceof ApiError &&
          error.status === 404 &&
          error.detail === "PROTO_NOT_FOUND"
        ) {
          setPhase("api_missing_proto")
          return
        }
        setPhase("api_proto_load_error")
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [needId])

  const flushPatch = useCallback(
    async (next: ProtoDocument) => {
      if (!apiMode || next.status === "final") return
      try {
        const out = await patchProto(needId, next)
        const normalized = normalizeApiProtoDocument(
          needId,
          out.status,
          out.version,
          out.document
        )
        setDoc((current) =>
          current ? { ...normalized, changes: current.changes } : normalized
        )
      } catch {
        // Keep local edits; user can retry by changing props again.
      }
    },
    [apiMode, needId]
  )

  const schedulePatch = useCallback(
    (next: ProtoDocument) => {
      if (!apiMode || next.status === "final") return
      if (patchTimer.current) clearTimeout(patchTimer.current)
      patchTimer.current = setTimeout(() => {
        void flushPatch(next)
      }, 450)
    },
    [apiMode, flushPatch]
  )

  const handleFinalizeApi = useCallback(async () => {
    if (patchTimer.current) {
      clearTimeout(patchTimer.current)
      patchTimer.current = null
    }
    const current = docRef.current
    if (current && apiMode && current.status !== "final") {
      await flushPatch(current)
    }
    const out = await finalizeProtoApi(needId)
    const normalized = normalizeApiProtoDocument(
      needId,
      out.proto.status,
      out.proto.version,
      out.proto.document
    )
    setDoc(normalized)
    return normalized
  }, [apiMode, flushPatch, needId])

  const handleNlPatch = useCallback(
    async (
      message: string,
      focusElementId: string,
      pageId?: string | null
    ) => {
      if (!apiMode) return false
      const current = docRef.current
      if (current?.status === "final") {
        appToast.info("已定稿", "不可再改")
        return false
      }
      try {
        const out = await patchProtoNl(needId, {
          message,
          focusElementId,
          pageId: pageId ?? null,
        })
        setDoc(
          normalizeApiProtoDocument(
            needId,
            out.proto.status,
            out.proto.version,
            out.proto.document
          )
        )
        appToast.success(out.assistant_text || "已更新")
        return true
      } catch (error) {
        if (error instanceof ApiError && error.detail === "PROTO_FINAL") {
          appToast.info("已定稿", "不可再改")
          return false
        }
        appToast.info("改稿失败", "请稍后再试")
        return false
      }
    },
    [apiMode, needId]
  )

  const handleTreePatch = useCallback(
    async (
      message: string,
      focus: {
        focusNodeId?: string
        focusElementId?: string
        pageId: string | null
      }
    ) => {
      if (!apiMode) return false
      const current = docRef.current
      if (current?.status === "final") {
        appToast.info("已定稿", "不可再改")
        return false
      }
      try {
        const out = await treePatchProto(needId, {
          message,
          ...(focus.focusNodeId ? { focusNodeId: focus.focusNodeId } : {}),
          ...(focus.focusElementId
            ? { focusElementId: focus.focusElementId }
            : {}),
          ...(focus.pageId ? { pageId: focus.pageId } : {}),
        })
        setDoc(
          normalizeApiProtoDocument(
            needId,
            out.proto.status,
            out.proto.version,
            out.proto.document
          )
        )
        appToast.success(out.assistant_text || "已更新")
        return true
      } catch (error) {
        if (error instanceof ApiError) {
          if (error.detail === "PROTO_FINAL") {
            appToast.info("已定稿", "不可再改")
            return false
          }
          if (error.detail === "PROTO_NO_TREE") {
            appToast.info("无结构树", "当前页不能做结构改稿")
            return false
          }
        }
        appToast.info("结构改稿失败", "请稍后再试")
        return false
      }
    },
    [apiMode, needId]
  )

  const handleUndo = useCallback(async () => {
    if (!apiMode) return false
    const current = docRef.current
    if (current?.status === "final") {
      appToast.info("已定稿", "不可再改")
      return false
    }
    if (!current?.previousSnapshot) {
      appToast.info("无法撤销", "没有可撤销的改稿")
      return false
    }
    try {
      const out = await undoProto(needId)
      setDoc(
        normalizeApiProtoDocument(
          needId,
          out.proto.status,
          out.proto.version,
          out.proto.document
        )
      )
      appToast.success(out.assistant_text || "已撤销")
      return true
    } catch (error) {
      if (error instanceof ApiError && error.detail === "PROTO_UNDO_EMPTY") {
        appToast.info("无法撤销", "没有可撤销的改稿")
        return false
      }
      if (error instanceof ApiError && error.detail === "PROTO_FINAL") {
        appToast.info("已定稿", "不可再改")
        return false
      }
      appToast.info("撤销失败", "请稍后再试")
      return false
    }
  }, [apiMode, needId])

  return {
    phase,
    apiMode,
    needApi,
    doc,
    setDoc,
    schedulePatch,
    handleFinalizeApi,
    handleNlPatch,
    handleTreePatch,
    handleUndo,
  }
}