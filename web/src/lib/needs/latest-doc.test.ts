import { describe, expect, it } from "vitest"
import { pickLatestDocMessage } from "./latest-doc"

describe("pickLatestDocMessage", () => {
  it("returns null for an empty list", () => {
    expect(pickLatestDocMessage([])).toBeNull()
  })

  it("returns null when no doc role", () => {
    expect(
      pickLatestDocMessage([{ role: "user", content: "hi", meta: null }])
    ).toBeNull()
  })

  it("ignores non-doc roles even when meta looks like a doc draft", () => {
    const result = pickLatestDocMessage([
      { role: "doc", content: "draft", meta: { command: "gen_doc", gaps: [], version: 1 } },
      {
        role: "assistant",
        content: "later reply",
        meta: { command: "gen_doc", gaps: [{ code: "UNCLEAR_SCOPE", message: "x" }], version: 9 },
      },
      { role: "user", content: "继续", meta: null },
    ])
    expect(result?.content).toBe("draft")
    expect(result?.gaps).toEqual([])
  })

  it("returns latest doc content and gaps", () => {
    const result = pickLatestDocMessage([
      { role: "doc", content: "old", meta: { command: "gen_doc", gaps: [], version: 1 } },
      {
        role: "doc",
        content: "new",
        meta: {
          command: "gen_doc",
          gaps: [{ code: "UNCLEAR_SCOPE", message: "范围" }],
          version: 2,
        },
      },
    ])
    expect(result?.content).toBe("new")
    expect(result?.gaps[0]?.code).toBe("UNCLEAR_SCOPE")
  })

  it("takes the last of many doc messages, skipping interleaved others", () => {
    const result = pickLatestDocMessage([
      { role: "doc", content: "v1", meta: { command: "gen_doc", gaps: [], version: 1 } },
      { role: "assistant", content: "ok", meta: null },
      { role: "doc", content: "v2", meta: { command: "gen_doc", gaps: [], version: 2 } },
      { role: "user", content: "再来", meta: null },
      { role: "doc", content: "v3", meta: { command: "gen_doc", gaps: [{ code: "NO_DECISION_LINK", message: "无结论" }], version: 3 } },
      { role: "assistant", content: "done", meta: null },
    ])
    expect(result?.content).toBe("v3")
    expect(result?.gaps).toHaveLength(1)
  })

  it("falls back to empty gaps when meta is missing", () => {
    expect(
      pickLatestDocMessage([{ role: "doc", content: "body", meta: null }])
    ).toEqual({
      content: "body",
      gaps: [],
      structureWarnings: [],
    })
  })

  it("falls back to empty gaps when meta is malformed", () => {
    const malformed: unknown[] = [
      "not-an-object",
      42,
      ["gaps"],
      { command: "gen_proto", gaps: [{ code: "UNCLEAR_SCOPE", message: "x" }] },
      { command: "gen_doc", gaps: "nope" },
      { command: "gen_doc" },
    ]
    for (const meta of malformed) {
      const result = pickLatestDocMessage([
        { role: "doc", content: "body", meta },
      ])
      expect(result?.content).toBe("body")
      expect(result?.gaps).toEqual([])
      expect(result?.structureWarnings).toEqual([])
    }
  })

  it("drops malformed gap entries but keeps valid ones", () => {
    const result = pickLatestDocMessage([
      {
        role: "doc",
        content: "body",
        meta: {
          command: "gen_doc",
          gaps: [{ code: "MISSING_ACCEPTANCE", message: "缺验收" }, { code: 1 }, null],
          version: 1,
        },
      },
    ])
    expect(result?.gaps).toEqual([
      { code: "MISSING_ACCEPTANCE", message: "缺验收" },
    ])
  })
})
