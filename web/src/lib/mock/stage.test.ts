import { describe, expect, it } from "vitest"
import { createMockDb } from "./db"
import { computeStage, getNeedState, nextAction } from "./stage"

describe("nextAction matrix", () => {
  it("returns 聊出结论 when thread has no decision (d2)", () => {
    const db = createMockDb()
    expect(nextAction("d2", db)).toMatchObject({
      label: "聊出结论",
      act: "go-ws",
      needId: "d2",
    })
    expect(computeStage("d2", db)).toBe(0)
  })

  it("returns 定稿 when explore proto exists but not finalized (d1)", () => {
    const db = createMockDb()
    expect(nextAction("d1", db)).toMatchObject({
      label: "定稿",
      act: "finalize",
      needId: "d1",
    })
    expect(computeStage("d1", db)).toBe(2)
  })

  it("returns 生成原型 after decision without proto", () => {
    const db = createMockDb()
    getNeedState("d1", db).protoReady = false
    expect(nextAction("d1", db)).toMatchObject({
      label: "生成原型",
      act: "gen-proto",
    })
  })

  it("returns 关联 UI 定稿 after finalize when ui missing", () => {
    const db = createMockDb()
    const state = getNeedState("d1", db)
    state.protoReady = true
    state.protoFinal = true
    const need = db.needs.find((item) => item.id === "d1")
    if (!need) throw new Error("missing d1")
    delete need.ui
    expect(nextAction("d1", db)).toMatchObject({
      label: "关联 UI 定稿",
      act: "ui-link",
    })
  })

  it("returns 生成需求文档 after ui linked", () => {
    const db = createMockDb()
    const state = getNeedState("d1", db)
    state.protoReady = true
    state.protoFinal = true
    state.docReady = false
    expect(nextAction("d1", db)).toMatchObject({
      label: "生成需求文档",
      act: "gen-doc",
    })
  })

  it("returns 生成埋点需求 when tracking not ready", () => {
    const db = createMockDb()
    const state = getNeedState("d1", db)
    state.protoReady = true
    state.protoFinal = true
    state.docReady = true
    expect(nextAction("d1", db)).toMatchObject({
      label: "生成埋点需求",
      act: "trk-gen",
    })
  })

  it("returns 打包交付 then 已交付", () => {
    const db = createMockDb()
    const state = getNeedState("d1", db)
    state.protoReady = true
    state.protoFinal = true
    state.docReady = true
    const need = db.needs.find((item) => item.id === "d1")
    if (!need?.tracking) throw new Error("missing tracking")
    need.tracking.ready = true

    expect(nextAction("d1", db)).toMatchObject({
      label: "打包交付",
      act: "pack",
    })

    state.pkgReady = true
    expect(nextAction("d1", db)).toMatchObject({
      label: "已交付",
      act: "",
      disabled: true,
    })
    expect(computeStage("d1", db)).toBe(4)
  })
})

describe("dual need isolation", () => {
  it("mutating d1 pipeline does not change d2 nextAction", () => {
    const db = createMockDb()
    const before = nextAction("d2", db)
    getNeedState("d1", db).pkgReady = true
    getNeedState("d1", db).docReady = true
    expect(nextAction("d2", db)).toEqual(before)
    expect(computeStage("d2", db)).toBe(0)
    expect(computeStage("d1", db)).toBe(4)
  })
})
