import { describe, expect, it } from "vitest"
import { derivePreflightUiState, summarizePreflight } from "./preflight"
import type { PreflightResult } from "./preflight"

describe("summarizePreflight", () => {
  it("is blocked when errors exist", () => {
    const result: PreflightResult = {
      ok: false,
      errors: [{ severity: "error", code: "ORPHAN_THRESHOLD", message: "x" }],
      warnings: [],
    }
    expect(summarizePreflight(result).canFinalize).toBe(false)
  })

  it("allows finalize when only warnings", () => {
    const result: PreflightResult = {
      ok: true,
      errors: [],
      warnings: [{ severity: "warning", code: "ORPHAN_LOW", message: "y" }],
    }
    const summary = summarizePreflight(result)
    expect(summary.canFinalize).toBe(true)
    expect(summary.warningCount).toBe(1)
  })
})

describe("derivePreflightUiState", () => {
  const clean: PreflightResult = { ok: true, errors: [], warnings: [] }
  const blocked: PreflightResult = {
    ok: false,
    errors: [{ severity: "error", code: "ORPHAN_THRESHOLD", message: "x" }],
    warnings: [],
  }

  it("API mode: loading (no result, no error) is fail-closed", () => {
    expect(
      derivePreflightUiState({ apiMode: true, result: null, loadError: false })
    ).toEqual({ state: "loading", canFinalize: false })
  })

  it("API mode: load error is fail-closed even with a stale clean result", () => {
    expect(
      derivePreflightUiState({ apiMode: true, result: null, loadError: true })
    ).toEqual({ state: "error", canFinalize: false })
    expect(
      derivePreflightUiState({ apiMode: true, result: clean, loadError: true })
    ).toEqual({ state: "error", canFinalize: false })
  })

  it("API mode: ready + no errors allows finalize", () => {
    expect(
      derivePreflightUiState({ apiMode: true, result: clean, loadError: false })
    ).toEqual({ state: "ready", canFinalize: true })
  })

  it("API mode: ready + errors blocks finalize", () => {
    expect(
      derivePreflightUiState({ apiMode: true, result: blocked, loadError: false })
    ).toEqual({ state: "ready", canFinalize: false })
  })

  it("API mode: ok=false with zero errors never yields a green state", () => {
    const inconsistent: PreflightResult = { ok: false, errors: [], warnings: [] }
    expect(
      derivePreflightUiState({
        apiMode: true,
        result: inconsistent,
        loadError: false,
      }).canFinalize
    ).toBe(false)
  })

  it("mock mode: never shows error/loading and keeps finalize enabled", () => {
    expect(
      derivePreflightUiState({ apiMode: false, result: null, loadError: false })
    ).toEqual({ state: "ready", canFinalize: true })
    expect(
      derivePreflightUiState({ apiMode: false, result: null, loadError: true })
    ).toEqual({ state: "ready", canFinalize: true })
  })
})
