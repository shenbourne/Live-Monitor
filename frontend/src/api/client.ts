export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    if (response.status === 401 && path !== '/auth/login') {
      window.dispatchEvent(new Event('live-monitor:auth-required'))
    }
    throw new ApiError(typeof error.detail === 'string' ? error.detail : '请求失败，请稍后重试', response.status)
  }
  if (!response.headers.get('content-type')?.includes('application/json')) return undefined as T
  return response.json() as Promise<T>
}

export function messageFrom(error: unknown) {
  return error instanceof ApiError ? error.message : '无法连接监控服务，请稍后重试'
}
