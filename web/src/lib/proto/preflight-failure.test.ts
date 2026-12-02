import { describe, expect, it } from "vitest"
import { isPreflightFailedDetail, parsePreflightFailure } from "./preflight"

describe("parsePreflightFailure", () => {
  it("parses the JSON-stringified finalize 400 detail", () => {
    const detail = JSON.stringify({
      code: "PROTO_PREFLIGHT_FAILED",
      errors: [{ severity: "error", code: "ORPHAN_THRESHOLD", message: "x" }],
      warnings: [{ severity: "warning", code: "ORPHAN_LOW", message: "y" }],
    })
    const result = parsePreflightFailure(detail)
    expect(result?.ok).toBe(false)
    expect(result?.errors).toHaveLength(1)
    expect(result?.warnings).toHaveLength(1)
  })

  it("returns null for plain string codes and other payloads", () => {
    expect(parsePreflightFailure("PROTO_FINAL")).toBeNull()
    expect(parsePreflightFailure(JSON.stringify({ code: "OTHER" }))).toBeNull()
    expect(parsePreflightFailure("null")).toBeNull()
  })

  it("returns null for malformed/empty-error PROTO_PREFLIGHT_FAILED payloads", () => {
    const bad = JSON.stringify({
      code: "PROTO_PREFLIGHT_FAILED",
      errors: "oops",
      warnings: [],
    })
    expect(parsePreflightFailure(bad)).toBeNull()
    const empty = JSON.stringify({
      code: "PROTO_PREFLIGHT_FAILED",
      errors: [],
      warnings: [],
    })
    expect(parsePreflightFailure(empty)).toBeNull()
    expect(isPreflightFailedDetail(bad)).toBe(true)
    expect(isPreflightFailedDetail(empty)).toBe(true)
  })
})

describe("isPreflightFailedDetail", () => {
  it("is false for non-preflight details", () => {
    expect(isPreflightFailedDetail("PROTO_FINAL")).toBe(false)
    expect(isPreflightFailedDetail(JSON.stringify({ code: "OTHER" }))).toBe(false)
    expect(isPreflightFailedDetail("not json")).toBe(false)
  })
})
