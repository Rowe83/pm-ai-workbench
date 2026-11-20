import { describe, expect, it } from "vitest"
import {
  buildMessagePayload,
  defaultSelectedIds,
  toggleChunkId,
} from "./chunk-selection"

describe("chunk-selection", () => {
  it("defaults to all chunk ids", () => {
    expect(
      defaultSelectedIds([
        { chunk_id: "a" },
        { chunk_id: null },
        { chunk_id: "b" },
      ]),
    ).toEqual(["a", "b"])
  })

  it("omits chunk_ids when none selected", () => {
    expect(buildMessagePayload("hi", [], "q")).toEqual({ content: "hi" })
  })

  it("includes chunk_ids and retrieve_query when selected", () => {
    expect(buildMessagePayload("hi", ["a"], "验证码")).toEqual({
      content: "hi",
      chunk_ids: ["a"],
      retrieve_query: "验证码",
    })
  })

  it("toggles membership", () => {
    expect(toggleChunkId(["a", "b"], "a")).toEqual(["b"])
    expect(toggleChunkId(["b"], "a")).toEqual(["b", "a"])
  })
})
