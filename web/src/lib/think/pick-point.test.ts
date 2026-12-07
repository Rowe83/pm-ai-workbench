import { describe, expect, it } from "vitest"
import {
  makePickablePointId,
  parsePickablePointId,
  pickPointLabel,
} from "./pick-point"

describe("pick-point", () => {
  it("round-trips messageId and point text", () => {
    const id = makePickablePointId("msg-1", "支持短信登录")
    expect(id).toBe("msg-1::支持短信登录")
    expect(parsePickablePointId(id)).toEqual({
      messageId: "msg-1",
      pointText: "支持短信登录",
    })
  })

  it("returns null for plain message ids", () => {
    expect(parsePickablePointId("msg-1")).toBeNull()
  })

  it("labels pickable points from point text", () => {
    expect(pickPointLabel("msg-1::支持短信登录", () => "整段消息")).toBe(
      "支持短信登录"
    )
    const long = "这是一段超过十二个字的要点文案内容"
    expect(pickPointLabel(`msg-1::${long}`, () => null)).toBe(long.slice(0, 12))
  })

  it("labels plain message ids via resolver", () => {
    expect(pickPointLabel("msg-1", () => "助手回复摘要")).toBe("助手回复摘要")
  })
})
