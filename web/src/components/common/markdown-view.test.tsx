import React from "react"
import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { MarkdownView } from "@/components/common/markdown-view"

describe("MarkdownView", () => {
  it("renders empty placeholder when content is blank", () => {
    const html = renderToStaticMarkup(<MarkdownView content="" />)
    expect(html).toContain("（无正文）")
  })

  it("renders markdown headings", () => {
    const html = renderToStaticMarkup(
      <MarkdownView content="# 背景\n\n段落文字" />
    )
    expect(html).toContain("背景")
    expect(html).toContain("段落文字")
  })

  it("renders gfm tables with border styles", () => {
    const html = renderToStaticMarkup(
      <MarkdownView content={"| 列A | 列B |\n| --- | --- |\n| 1 | 2 |"} />
    )
    expect(html).toContain("<table")
    expect(html).toContain("border-border")
    expect(html).toContain("列A")
    expect(html).toContain("<td")
  })
})