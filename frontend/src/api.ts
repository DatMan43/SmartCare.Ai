const browserHost = typeof window === 'undefined' ? 'localhost' : window.location.hostname
const isPrivateLanAddress = /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(browserHost)
const lanApiUrl = typeof window === 'undefined' ? '' : `${window.location.protocol}//${browserHost}:8000/api`
export const API_BASE_URL = isPrivateLanAddress
  ? lanApiUrl
  : import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api'
const API_BASE = API_BASE_URL
export type User = { id: number; username: string; email: string; first_name: string; last_name: string; role: 'patient'|'doctor'|'facility'|'admin'; phone: string; location: string; date_of_birth?: string; gender?: string }
export type Assessment = { id:number; symptoms:string[]; duration:string; severity:string; analysis:string; recommendation:string; emergency:boolean; suggested_facilities:Facility[]; referral_notice:string; created_at:string }
export type AdminStats = { total_users:number; total_patients:number; total_doctors:number; verified_doctors:number; total_facilities:number; verified_facilities:number; pending_facilities:number; total_appointments:number; pending_appointments:number; completed_appointments:number; symptom_assessments:number; chat_sessions:number }
export type AdminUser = Pick<User,'id'|'username'|'email'|'first_name'|'last_name'|'role'|'phone'|'location'> & {is_active:boolean}
export type AdminDoctor = {id:number; user:number; name:string; email:string; specialization:string; qualifications:string; photo_url:string; years_experience:number; facility:number|null; location:string; availability:string; professional_description:string; verified:boolean; active:boolean}
export type AdminFacility = Facility & {verified:boolean; active:boolean}
export type AdminArticle = Article & {published:boolean}
export type AdminAppointment = {id:number; patient:number; patient_name:string; doctor_name:string; appointment_date:string; start_time:string; status:Appointment['status']}
export type ChatMessage = { id:number; sender:'user'|'assistant'; message:string; timestamp:string }
export type ChatSession = { id:number; created_at:string; messages:ChatMessage[] }
export type DoctorMessage = { id:number; sender:number; sender_name:string; body:string; audio_url:string|null; image_url:string|null; video_url:string|null; created_at:string; delivery_status:'sent'|'delivered'|'read'|'received' }
export type DoctorConversation = { id:number; doctor_id:number; doctor_name:string; patient_name:string; created_at:string; updated_at:string; last_message:DoctorMessage|null; messages:DoctorMessage[] }
export type Doctor = { id:number; name:string; specialization:string; qualifications:string; photo_url:string; years_experience:number; facility_name:string; location:string; availability:string; professional_description:string }
export type Facility = { id:number; name:string; facility_type:string; address:string; location:string; latitude:number|string|null; longitude:number|string|null; phone:string; services:string[]; opening_hours:string; emergency_available:boolean }
export type Article = { id:number; title:string; category:string; content:string; source:string; when_to_seek_care:string; created_at:string }
export type AppointmentSlot = { id:number; doctor:number; doctor_name:string; specialization:string; facility_name:string; appointment_date:string; start_time:string; enabled:boolean; booked:boolean }
export type Appointment = { id:number; patient:number; patient_name:string; doctor_id:number; doctor_name:string; specialization:string; facility_name:string; slot:number; appointment_date:string; start_time:string; reason:string; status:'pending'|'confirmed'|'rejected'|'cancelled'|'completed'; created_at:string; updated_at:string }
let csrfToken = ''

class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

async function refreshCsrfToken() {
  let response: Response
  try {
    response = await fetch(`${API_BASE}/auth/browser/csrf/`, { credentials: 'include', cache: 'no-store' })
  } catch {
    throw new Error('Cannot reach SmartCare right now. Check your connection and try again.')
  }
  const payload = await response.json().catch(() => null)
  if (!response.ok || typeof payload?.csrfToken !== 'string') {
    throw new Error('Unable to start a secure browser session. Refresh the page and try again.')
  }
  csrfToken = payload.csrfToken
}

export async function restoreBrowserSession(): Promise<User | null> {
  await refreshCsrfToken()
  try {
    return await api<User>('/auth/browser/me/')
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

export function clearBrowserSession() {
  csrfToken = ''
}

export async function apiBlob(path:string):Promise<Blob> {
  const headers = new Headers()
  let response:Response
  try { response=await fetch(`${API_BASE}${path}`,{headers,credentials:'include',cache:'no-store'}) }
  catch { throw new Error('Cannot reach SmartCare right now. Check your connection and try again.') }
  if(!response.ok) {
    const payload=await response.json().catch(()=>null)
    throw new Error(payload?.detail || `Unable to load voice note (${response.status})`)
  }
  return response.blob()
}
export async function api<T>(path:string, options:RequestInit = {}):Promise<T> {
  const headers = new Headers(options.headers)
  if (!(options.body instanceof FormData) && options.body) headers.set('Content-Type','application/json')
  const method = (options.method || 'GET').toUpperCase()
  if (!['GET', 'HEAD', 'OPTIONS', 'TRACE'].includes(method)) {
    if (!csrfToken) await refreshCsrfToken()
    headers.set('X-CSRFToken', csrfToken)
  }
  let response:Response
  try { response=await fetch(`${API_BASE}${path}`,{...options,headers,credentials:'include',cache:'no-store'}) }
  catch { throw new Error('Cannot reach SmartCare right now. Check your connection and try again.') }
  const payload=await response.json().catch(()=>null)
  if(!response.ok) {
    const detail=payload?.detail || (payload !== null && typeof payload==='object' ? Object.values(payload).flat().join(' ') : '')
    throw new ApiError(detail || `Request failed (${response.status})`, response.status)
  }
  if (typeof payload?.csrfToken === 'string') csrfToken = payload.csrfToken
  return payload as T
}
