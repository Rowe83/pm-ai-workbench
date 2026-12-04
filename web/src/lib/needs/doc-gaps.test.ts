import { describe, expect, it } from "vitest"
import { gapLabel, readDocMessageMeta } from "./doc-gaps"

describe("gapLabel", () => {
  it("maps known codes to Chinese labels", () => {
    expect(gapLabel("MISSING_ACCEPTANCE")).toBe("缺验收标准")
    expect(gapLabel("UNCLEAR_SCOPE")).toBe("范围不清")
    expect(gapLabel("NO_DECISION_LINK")).toBe("未关联结论")
    expect(gapLabel("GENERATION_FAILED")).toBe("缺口检测失败")
  })

  it("falls back to the raw code", () => {
    expect(gapLabel("SOMETHING_NEW")).toBe("SOMETHING_NEW")
  })
})

describe("readDocMessageMeta", () => {
  it("returns meta for a valid gen_doc payload", () => {
    const meta = readDocMessageMeta({
      command: "gen_doc",
      gaps: [{ code: "UNCLEAR_SCOPE", message: "m", ref: null }],
      draft_version: 3,
    })
    expect(meta?.draft_version).toBe(3)
    expect(meta?.gaps).toHaveLength(1)
  })

  it("drops malformed gaps and rejects non gen_doc meta", () => {
    expect(readDocMessageMeta(null)).toBeNull()
    expect(readDocMessageMeta({ command: "gen_proto" })).toBeNull()
    const meta = readDocMessageMeta({
      command: "gen_doc",
      gaps: [{ code: 1 }, { code: "A", message: "ok" }],
      version: "x",
    })
    expect(meta).toEqual({
      command: "gen_doc",
      gaps: [{ code: "A", message: "ok" }],
      draft_version: 0,
      proto_version: undefined,
      structure_warnings: [],
    })
  })
})
