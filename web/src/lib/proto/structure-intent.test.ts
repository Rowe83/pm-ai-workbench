import { describe, expect, it } from "vitest"
import { isListStructureIntent, isStructureIntent } from "./structure-intent"

describe("isStructureIntent", () => {
  it("routes add list item", () => {
    expect(isStructureIntent("新增列表项「希瓦小牛」")).toBe(true)
    expect(isStructureIntent("新增一条列表数据")).toBe(true)
    expect(isStructureIntent("加一条数据")).toBe(true)
  })

  it("routes layout / align chips", () => {
    expect(isStructureIntent("这个块间距大一点")).toBe(true)
    expect(isStructureIntent("和手机号框对齐")).toBe(true)
  })

  it("routes delete / copy / move", () => {
    expect(isStructureIntent("删除这一项")).toBe(true)
    expect(isStructureIntent("删掉第2项")).toBe(true)
    expect(isStructureIntent("复制这一行")).toBe(true)
    expect(isStructureIntent("把这项移到第一")).toBe(true)
  })

  it("routes add button / alert", () => {
    expect(isStructureIntent("底栏加个按钮")).toBe(true)
    expect(isStructureIntent("加个提示条")).toBe(true)
  })

  it("keeps pure style as non-structure", () => {
    expect(isStructureIntent("主色换成青绿")).toBe(false)
    expect(isStructureIntent("字体加粗")).toBe(false)
    expect(isStructureIntent("文案改成立即登录")).toBe(false)
  })

  it("routes short add phrasing when list is focused", () => {
    expect(isListStructureIntent("加一条希瓦小牛", true)).toBe(true)
    expect(isListStructureIntent("希瓦小牛", true)).toBe(false)
    expect(isListStructureIntent("加一条希瓦小牛", false)).toBe(false)
  })

  it("routes add agreement row vs prop-only agreement status", () => {
    expect(isStructureIntent("加一条协议")).toBe(true)
    expect(isStructureIntent("新增协议行")).toBe(true)
    expect(isStructureIntent("在协议清单加一条《补充协议》")).toBe(true)
    expect(isStructureIntent("把协议改成已阅读")).toBe(false)
  })

  it("routes bare add phrasing when list is focused", () => {
    expect(isListStructureIntent("加一条", true)).toBe(true)
  })
})
