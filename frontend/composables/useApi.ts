// Cliente HTTP central. Adjunta el access token y, si expiró, intenta UNA renovación
// con la cookie httpOnly de refresh antes de reintentar la petición original.
export class ApiError extends Error {
  code: string
  status: number
  details?: any[]
  constructor(status: number, code: string, message: string, details?: any[]) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

let refreshing: Promise<boolean> | null = null

export function useApi() {
  const config = useRuntimeConfig()
  const auth = useAuth()

  async function raw<T = any>(path: string, opts: any = {}): Promise<{ data: T; meta?: any }> {
    try {
      const res: any = await $fetch(path, {
        baseURL: config.public.apiBase,
        credentials: 'include',
        ...opts,
        headers: {
          ...(opts.headers || {}),
          ...(auth.accessToken.value ? { Authorization: `Bearer ${auth.accessToken.value}` } : {}),
        },
      })
      return { data: res.data, meta: res.meta }
    } catch (e: any) {
      const body = e?.data?.error
      throw new ApiError(e?.statusCode || e?.response?.status || 0, body?.code || 'NETWORK_ERROR', body?.message || 'No se pudo conectar con el servidor', body?.details)
    }
  }

  async function request<T = any>(path: string, opts: any = {}) {
    try {
      return await raw<T>(path, opts)
    } catch (err: any) {
      const canRetry = err.status === 401 && ['TOKEN_EXPIRED', 'TOKEN_INVALID', 'TOKEN_MISSING'].includes(err.code) && !path.startsWith('/auth/')
      if (!canRetry) throw err
      refreshing ||= auth.refresh().finally(() => { refreshing = null })
      if (!(await refreshing)) throw err
      return raw<T>(path, opts)
    }
  }

  return {
    get: <T = any>(path: string, query?: Record<string, any>) => request<T>(path, { query: clean(query) }),
    post: <T = any>(path: string, body?: any) => request<T>(path, { method: 'POST', body }),
    put: <T = any>(path: string, body?: any) => request<T>(path, { method: 'PUT', body }),
    patch: <T = any>(path: string, body?: any) => request<T>(path, { method: 'PATCH', body }),
    del: <T = any>(path: string) => request<T>(path, { method: 'DELETE' }),
  }
}

function clean(q?: Record<string, any>) {
  if (!q) return undefined
  return Object.fromEntries(Object.entries(q).filter(([, v]) => v !== '' && v !== null && v !== undefined))
}
