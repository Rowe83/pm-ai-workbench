import { describe, expect, it } from "vitest"
import {
  decisionBannerDismissKey,
  isDecisionBannerDismissed,
} from "@/components/need-workspace/decision-guidance-banner"

describe("DecisionGuidanceBanner storage", () => {
  it("builds dismiss key from need id", () => {
    expect(decisionBannerDismissKey("need-1")).toBe(
      "pm-ai-decision-banner-dismiss-need-1"
    )
  })

  it("treats missing storage as not dismissed", () => {
    const storage = {
      getItem: () => null,
    }
    expect(isDecisionBannerDismissed("n1", storage)).toBe(false)
  })

  it("treats stored flag as dismissed", () => {
    const storage = {
      getItem: (key: string) =>
        key === "pm-ai-decision-banner-dismiss-n1" ? "1" : null,
    }
    expect(isDecisionBannerDismissed("n1", storage)).toBe(true)
  })
})