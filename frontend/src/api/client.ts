// Base fetch wrapper with uniform error handling

const BASE_URL = ''  // proxied by Vite in dev

interface ApiError {
  detail: string
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const isFormData = options.body instanceof FormData
  const headers: Record<string, string> = {
    ...options.headers as Record<string, string>,
  }

  if (!isFormData) {
    headers['Content-Type'] = 'application/json'
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  })

  if (!response.ok) {
    let detail = `HTTP ${response.status}`
    try {
      const err: ApiError = await response.json()
      detail = err.detail ?? detail
    } catch {
      // ignore
    }
    throw new Error(detail)
  }

  return response.json() as Promise<T>
}

export const apiClient = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown, options: RequestInit = {}) =>
    request<T>(path, {
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body),
      ...options,
    }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
}
