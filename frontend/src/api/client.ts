export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

async function request(path: string, method = 'GET', body?: unknown): Promise<Response> {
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
  return response
}

async function readJson<T>(response: Response): Promise<T> {
  if (!response.headers.get('content-type')?.includes('application/json')) return undefined as T
  return response.json() as Promise<T>
}

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  return readJson<T>(await request(path, method, body))
}

export async function apiWithHeaders<T>(
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<{ data: T; headers: Headers }> {
  const response = await request(path, method, body)
  return { data: await readJson<T>(response), headers: response.headers }
}

export function messageFrom(error: unknown) {
  return error instanceof ApiError ? error.message : '无法连接监控服务，请稍后重试'
}
