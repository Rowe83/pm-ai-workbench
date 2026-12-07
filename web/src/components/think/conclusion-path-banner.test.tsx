import React from "react"
import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { ConclusionPathBanner } from "@/components/think/conclusion-path-banner"

describe("ConclusionPathBanner", () => {
  it("renders with conclusion-path-banner testid", () => {
    const html = renderToStaticMarkup(<ConclusionPathBanner pickedCount={1} />)
    expect(html).toContain('data-testid="conclusion-path-banner"')
    expect(html).toContain("回答澄清问题")
    expect(html).toContain("勾选「可勾选要点」或点「收进」")
    expect(html).toContain("点「生成需求结论」")
  })

  it("emphasizes step 2 when pickedCount is 0", () => {
    const html = renderToStaticMarkup(<ConclusionPathBanner pickedCount={0} />)
    expect(html).toContain("还没有收进要点")
  })

  it("does not show empty-pick note when pickedCount > 0", () => {
    const html = renderToStaticMarkup(<ConclusionPathBanner pickedCount={2} />)
    expect(html).not.toContain("还没有收进要点")
  })
})
