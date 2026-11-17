import { describe, expect, it } from "vitest"
import { parseSseBlock, splitSseChunks } from "./sse"

describe("parseSseBlock", () => {
  it("parses event and JSON data", () => {
    const parsed = parseSseBlock('event: token\ndata: {"delta":"你好"}\n')
    expect(parsed).toEqual({ event: "token", data: { delta: "你好" } })
  })

  it("parses done payload", () => {
    const parsed = parseSseBlock(
      'event: done\ndata: {"assistant_message_id":"a1","content":"全文","title":"题"}\n'
    )
    expect(parsed?.event).toBe("done")
    expect(parsed?.data).toEqual({
      assistant_message_id: "a1",
      content: "全文",
      title: "题",
    })
  })
})

describe("splitSseChunks", () => {
  it("splits complete frames and keeps remainder", () => {
    const { blocks, rest } = splitSseChunks(
      'event: meta\ndata: {"title":"a"}\n\nevent: token\ndata: {"delta":"x'
    )
    expect(blocks).toHaveLength(1)
    expect(blocks[0]).toContain("event: meta")
    expect(rest).toContain("event: token")
  })
})
