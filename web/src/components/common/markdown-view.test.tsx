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
})