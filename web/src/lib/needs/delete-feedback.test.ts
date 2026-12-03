import { describe, expect, it } from "vitest"
import { ApiError } from "../api"
import {
  THREAD_ATTACHED_TEXT,
  needDeleteFeedback,
  threadDeleteFeedback,
} from "./delete-feedback"

describe("needDeleteFeedback", () => {
  it("maps 404 to not-found with refresh", () => {
    expect(needDeleteFeedback(new ApiError(404, "NEED_NOT_FOUND"))).toEqual({
      title: "已不存在",
      shouldRefresh: true,
    })
  })

  it("surfaces ApiError detail without refresh", () => {
    expect(needDeleteFeedback(new ApiError(500, "DB_DOWN"))).toEqual({
      title: "删除失败",
      description: "DB_DOWN",
      shouldRefresh: false,
    })
  })

  it("falls back for ApiError without detail and unknown errors", () => {
    const expected = { title: "删除失败", shouldRefresh: false }
    expect(needDeleteFeedback(new ApiError(500, ""))).toEqual(expected)
    expect(needDeleteFeedback(new Error("boom"))).toEqual(expected)
    expect(needDeleteFeedback(null)).toEqual(expected)
  })
})

describe("threadDeleteFeedback", () => {
  it("maps 409 to attached info with refresh", () => {
    expect(threadDeleteFeedback(new ApiError(409, "THREAD_ATTACHED"))).toEqual({
      title: THREAD_ATTACHED_TEXT,
      shouldRefresh: true,
      kind: "info",
    })
  })

  it("maps 404 to not-found info with refresh", () => {
    expect(threadDeleteFeedback(new ApiError(404, "NOT_FOUND"))).toEqual({
      title: "已不存在",
      shouldRefresh: true,
      kind: "info",
    })
  })

  it("maps other ApiError to error with detail", () => {
    expect(threadDeleteFeedback(new ApiError(500, "DB_DOWN"))).toEqual({
      title: "删除失败",
      description: "DB_DOWN",
      shouldRefresh: false,
      kind: "error",
    })
  })

  it("uses retry hint for unknown errors", () => {
    expect(threadDeleteFeedback(new Error("boom"))).toEqual({
      title: "删除失败",
      description: "请稍后重试",
      shouldRefresh: false,
      kind: "error",
    })
  })
})
