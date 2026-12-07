import React from "react"
import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { ThinkAssistantSections } from "@/components/think/think-assistant-sections"

describe("ThinkAssistantSections", () => {
  it("renders markdown list or heading when no sections", () => {
    const html = renderToStaticMarkup(
      <ThinkAssistantSections content={"## 背景\n\n- 第一点\n- 第二点"} />
    )
    expect(html).toMatch(/<h2[^>]*>/)
    expect(html).toContain("<ul")
    expect(html).toContain("背景")
    expect(html).toContain("第一点")
  })

  it("renders markdown body and plain section cards when sections exist", () => {
    const html = renderToStaticMarkup(
      <ThinkAssistantSections
        content={[
          "## 背景说明",
          "",
          "这是一段分析。",
          "",
          "## 澄清问题",
          "- 是否短信验证码？",
          "## 建议下一步",
          "- 补充频控规则",
        ].join("\n")}
      />
    )
    expect(html).toMatch(/<h2[^>]*>/)
    expect(html).toContain("背景说明")
    expect(html).toContain("澄清问题")
    expect(html).toContain("建议下一步")
    expect(html).toContain("是否短信验证码？")
  })
})
