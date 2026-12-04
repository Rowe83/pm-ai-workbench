import { describe, expect, it } from "vitest"
import { parseThinkSections } from "./parse-think-sections"

describe("parseThinkSections", () => {
  it("splits body and three sections", () => {
    const parsed = parseThinkSections(
      [
        "先确认登录场景。",
        "",
        "## 澄清问题",
        "- 是否短信验证码？",
        "## 建议下一步",
        "- 补充频控规则",
        "## 可勾选要点",
        "- 登录需短信验证码",
      ].join("\n")
    )
    expect(parsed.body).toContain("登录场景")
    expect(parsed.clarifying).toEqual(["是否短信验证码？"])
    expect(parsed.nextSteps).toEqual(["补充频控规则"])
    expect(parsed.pickable).toEqual(["登录需短信验证码"])
  })

  it("returns empty sections when headers missing", () => {
    const parsed = parseThinkSections("普通回复")
    expect(parsed.body).toBe("普通回复")
    expect(parsed.pickable).toEqual([])
  })
})
