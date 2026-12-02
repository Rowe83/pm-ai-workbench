export type PreflightSeverity = "error" | "warning"

export type PreflightIssue = {
  severity: PreflightSeverity
  code: string
  message: string
  ref?: Record<string, string>
}

export type PreflightResult = {
  ok: boolean
  errors: PreflightIssue[]
  warnings: PreflightIssue[]
}

export type PreflightSummary = {
  canFinalize: boolean
  errorCount: number
  warningCount: number
}

export const PROTO_PREFLIGHT_FAILED = "PROTO_PREFLIGHT_FAILED"

export const summarizePreflight = (result: PreflightResult): PreflightSummary => ({
  canFinalize: result.errors.length === 0,
  errorCount: result.errors.length,
  warningCount: result.warnings.length,
})

export type PreflightUiState = "loading" | "error" | "ready"

export type PreflightUiInput = {
  apiMode: boolean
  result: PreflightResult | null
  loadError: boolean
}

/**
 * Fail-closed in API mode: finalize is only allowed in `ready` with no errors
 * and `ok` not false. Mock mode has no backend, so it stays `ready`/enabled.
 */
export const derivePreflightUiState = ({
  apiMode,
  result,
  loadError,
}: PreflightUiInput): { state: PreflightUiState; canFinalize: boolean } => {
  if (!apiMode) return { state: "ready", canFinalize: true }
  if (loadError) return { state: "error", canFinalize: false }
  if (result === null) return { state: "loading", canFinalize: false }
  return {
    state: "ready",
    canFinalize: result.ok && summarizePreflight(result).canFinalize,
  }
}

const isIssueList = (value: unknown): value is PreflightIssue[] =>
  Array.isArray(value) &&
  value.every(
    (item) =>
      typeof item === "object" &&
      item !== null &&
      typeof (item as { code?: unknown }).code === "string" &&
      typeof (item as { message?: unknown }).message === "string"
  )

const parseFailurePayload = (
  detail: string
): { errors: unknown; warnings: unknown } | null => {
  try {
    const data: unknown = JSON.parse(detail)
    if (typeof data !== "object" || data === null) return null
    const payload = data as { code?: unknown; errors?: unknown; warnings?: unknown }
    if (payload.code !== PROTO_PREFLIGHT_FAILED) return null
    return { errors: payload.errors, warnings: payload.warnings }
  } catch {
    return null
  }
}

/** True when `detail` carries the PROTO_PREFLIGHT_FAILED code (even if malformed). */
export const isPreflightFailedDetail = (detail: string): boolean =>
  parseFailurePayload(detail) !== null

/**
 * `apiFetch` throws `ApiError` whose `detail` is a string; object details
 * (finalize 400) arrive JSON-stringified. Returns null when `detail` is not a
 * well-formed PROTO_PREFLIGHT_FAILED payload (malformed ones also yield null;
 * use `isPreflightFailedDetail` to tell them apart).
 */
export const parsePreflightFailure = (
  detail: string
): PreflightResult | null => {
  const payload = parseFailurePayload(detail)
  if (!payload) return null
  // A failure with no valid, non-empty errors is malformed: never trust it.
  if (!isIssueList(payload.errors) || payload.errors.length === 0) return null
  const warnings = isIssueList(payload.warnings) ? payload.warnings : []
  return { ok: false, errors: payload.errors, warnings }
}
