import React from "react"
import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { ThinkAssistantSections } from "@/components/think/think-assistant-sections"

const baseProps = {
  messageId: "msg-1",
  pickedIds: [] as string[],
  onTogglePick: vi.fn(),
}

describe("ThinkAssistantSections", () => {
  it("renders markdown list or heading when no sections", () => {
    const html = renderToStaticMarkup(
      <ThinkAssistantSections
        content={"## 背景\n\n- 第一点\n- 第二点"}
        {...baseProps}
      />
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
        {...baseProps}
      />
    )
    expect(html).toMatch(/<h2[^>]*>/)
    expect(html).toContain("背景说明")
    expect(html).toContain("澄清问题")
    expect(html).toContain("建议下一步")
    expect(html).toContain("是否短信验证码？")
  })

  it("renders independent checkboxes for pickable section items", () => {
    const html = renderToStaticMarkup(
      <ThinkAssistantSections
        content={[
          "## 可勾选要点",
          "- 支持短信登录",
          "- 支持频控",
        ].join("\n")}
        messageId="msg-pick"
        pickedIds={["msg-pick::支持短信登录"]}
        onTogglePick={vi.fn()}
      />
    )
    expect(html).toContain("可勾选要点")
    expect(html).toContain('type="checkbox"')
    expect(html).toContain('aria-label="勾选要点：支持短信登录"')
    expect(html).toContain('aria-label="勾选要点：支持频控"')
    const checkedCount = (html.match(/\schecked(=|"|[\s>])/g) ?? []).length
    expect(checkedCount).toBe(1)
  })

  it("keeps clarifying and nextSteps as plain bullets without checkboxes", () => {
    const html = renderToStaticMarkup(
      <ThinkAssistantSections
        content={[
          "## 澄清问题",
          "- 是否短信验证码？",
          "## 建议下一步",
          "- 补充频控规则",
        ].join("\n")}
        {...baseProps}
      />
    )
    expect(html).toContain("澄清问题")
    expect(html).toContain("建议下一步")
    expect(html).not.toContain('type="checkbox"')
  })
})
