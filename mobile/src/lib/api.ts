import Constants from 'expo-constants'

const devHost = Constants.expoConfig?.hostUri?.split(':')[0]
export const API_ROOT = (process.env.EXPO_PUBLIC_API_URL?.trim() || (devHost ? `http://${devHost}:8000/api` : 'http://127.0.0.1:8000/api')).replace(/\/$/, '')

export async function api<T>(path: string, options: { method?: string; token?: string; body?: unknown } = {}): Promise<T> {
  const requestUrl = `${API_ROOT}/${path.replace(/^\/+/, '')}`
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.token) headers.Authorization = `Token ${options.token}`
  let response: Response
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
  try {
    if (options.body !== undefined && !isFormData) headers['Content-Type'] = 'application/json'
    response = await fetch(requestUrl, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : isFormData ? options.body as FormData : JSON.stringify(options.body),
    })
  } catch {
    throw new Error('Cannot reach SmartCare. Check that the backend is running and your phone is on the same Wi-Fi as the computer.')
  }
  const payload = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    const detail = errorMessage(payload)
    if (response.status === 404) {
      throw new Error(`SmartCare API endpoint not found: ${requestUrl}. Check that Django is running from the SmartCare backend project.`)
    }
    throw new Error(detail || `Request failed (${response.status}).`)
  }
  return payload as T
}

function errorMessage(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return ''
  const record = payload as Record<string, unknown>
  if (typeof record.detail === 'string') return record.detail
  return Object.values(record).flatMap((value) => Array.isArray(value) ? value : [value]).find((value) => typeof value === 'string') as string ?? ''
}

export type User = {
  id: number
  username: string
  email: string
  first_name: string
  last_name: string
  role: 'patient' | 'doctor' | 'facility' | 'admin'
  phone: string
  location: string
  date_of_birth?: string | null
  gender?: string
}

export type AuthResponse = { token: string; user: User }
export type RegistrationResponse = { verification_required: boolean; email: string; code_delivery: string; detail: string }
export type PasswordResetResponse = { detail: string; code_delivery?: string }
