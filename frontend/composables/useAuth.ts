export interface User { id: string; name: string; email: string; role: 'administrator' | 'organizer' | 'attendee'; emailVerified: boolean }

// El access token vive SOLO en memoria (no en localStorage): un XSS no puede robarlo de storage.
// La sesión se recupera al recargar con la cookie httpOnly de refresh.
export function useAuth() {
  const user = useState<User | null>('auth:user', () => null)
  const accessToken = useState<string | null>('auth:token', () => null)
  const ready = useState<boolean>('auth:ready', () => false)
  const config = useRuntimeConfig()

  const base = (path: string, body?: any) =>
    $fetch<any>(path, { baseURL: config.public.apiBase, method: 'POST', credentials: 'include', body })

  function setSession(data: any) {
    user.value = data.user
    accessToken.value = data.accessToken
  }

  async function refresh(): Promise<boolean> {
    try {
      const res = await base('/auth/refresh')
      setSession(res.data)
      return true
    } catch {
      user.value = null
      accessToken.value = null
      return false
    }
  }

  async function init() {
    if (!ready.value) { await refresh(); ready.value = true }
  }

  async function login(email: string, password: string) {
    try { setSession((await base('/auth/login', { email, password })).data) } catch (e: any) { throw toError(e) }
  }
  async function loginWithGoogle(idToken: string, role?: string) {
    try { setSession((await base('/auth/google', { idToken, role })).data) } catch (e: any) { throw toError(e) }
  }
  async function register(payload: { name: string; email: string; password: string; role: string }) {
    try { return (await base('/auth/register', payload)).data } catch (e: any) { throw toError(e) }
  }
  async function logout() {
    try { await base('/auth/logout') } catch { /* nada */ }
    user.value = null
    accessToken.value = null
    await navigateTo('/login')
  }

  const homeFor = (role?: string) => (role === 'administrator' ? '/admin' : role === 'organizer' ? '/organizer' : '/')
  return { user, accessToken, ready, init, refresh, login, loginWithGoogle, register, logout, homeFor }
}

function toError(e: any) {
  const b = e?.data?.error
  const err: any = new Error(b?.message || 'No se pudo conectar con el servidor')
  err.code = b?.code
  err.details = b?.details
  return err
}
