export class ApiError extends Error {
  status: number
  detail: string

  constructor(status: number, detail: string) {
    super(detail)
    this.name = "ApiError"
    this.status = status
    this.detail = detail
  }
}

export const getApiBase = (): string => {
  const base = process.env.NEXT_PUBLIC_API_BASE?.trim()
  return base && base.length > 0 ? base.replace(/\/$/, "") : "http://127.0.0.1:8091"
}

const parseDetail = async (response: Response): Promise<string> => {
  try {
    const data: unknown = await response.json()
    if (typeof data === "object" && data !== null && "detail" in data) {
      const detail = (data as { detail: unknown }).detail
      if (typeof detail === "string") return detail
      return JSON.stringify(detail)
    }
  } catch {
    // ignore parse errors
  }
  return response.statusText || `HTTP ${response.status}`
}

export const apiFetch = async <T>(
  path: string,
  init?: RequestInit
): Promise<T> => {
  const url = `${getApiBase()}${path.startsWith("/") ? path : `/${path}`}`
  const response = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...init?.headers,
    },
  })
  if (!response.ok) {
    throw new ApiError(response.status, await parseDetail(response))
  }
  if (response.status === 204) {
    return undefined as T
  }
  return (await response.json()) as T
}
