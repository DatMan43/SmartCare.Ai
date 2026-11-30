import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import PasswordInput from './PasswordInput'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('password visibility', () => {
  it('lets users show and hide a password before submitting', () => {
    render(<PasswordInput label="Password" name="password" />)
    const password = screen.getByLabelText('Password')
    expect(password).toHaveAttribute('type', 'password')
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(password).toHaveAttribute('type', 'text')
    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(password).toHaveAttribute('type', 'password')
  })
})

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response
}

function stubBrowserFetch(fetchMock: typeof fetch, sessionUser: unknown = null) {
  const browserFetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.includes('/auth/browser/csrf/')) return Promise.resolve(jsonResponse({ csrfToken: 'test-csrf-token' }))
    if (url.includes('/auth/browser/me/')) {
      return Promise.resolve(sessionUser ? jsonResponse(sessionUser) : jsonResponse({ detail: 'Authentication credentials were not provided.' }, 401))
    }
    return fetchMock(input, init)
  })
  vi.stubGlobal('fetch', browserFetch)
  return browserFetch
}

describe('SmartCare patient workflows', () => {
  it('lets users reveal and hide their password on the login form', async () => {
    render(<MemoryRouter initialEntries={['/login']}><App /></MemoryRouter>)
    const password = await screen.findByLabelText('Password')
    expect(password).toHaveAttribute('type', 'password')
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(password).toHaveAttribute('type', 'text')
  })

  it('shows the public landing page and healthcare navigation', async () => {
    render(<MemoryRouter><App /></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: /your intelligent healthcare companion/i })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /find a doctor/i })).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main-content')
    const navigationToggle = screen.getByRole('button', { name: 'Open navigation' })
    expect(navigationToggle).toHaveAttribute('aria-controls', 'main-navigation')
    expect(navigationToggle).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(navigationToggle)
    expect(screen.getByRole('button', { name: 'Close navigation' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('shows a back button on inner pages and returns to home safely', async () => {
    render(<MemoryRouter initialEntries={['/login']}><App /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: 'Back' }))
    expect(await screen.findByRole('heading', { name: /your intelligent healthcare companion/i })).toBeInTheDocument()
  })

  it('registers a patient and opens the patient dashboard', async () => {
    const user = { id: 7, username: 'amina', email: 'amina@example.test', first_name: 'Amina', last_name: 'Kamara', role: 'patient', phone: '', location: '' }
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ verification_required: true, email: user.email, code_delivery: 'terminal' }, 201))
      .mockResolvedValueOnce(jsonResponse({ user }))
      .mockResolvedValueOnce(jsonResponse([]))
    stubBrowserFetch(fetchMock)
    render(<MemoryRouter initialEntries={['/register']}><App /></MemoryRouter>)

    fireEvent.change(await screen.findByLabelText('First name'), { target: { value: 'Amina' } })
    fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Kamara' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'amina@example.test' } })
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'amina' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'SafePass!234' } })
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'SafePass!234' } })
    fireEvent.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByText(/printed in the backend terminal/i)).toBeInTheDocument()
    expect(localStorage.getItem('smartcare_token')).toBeNull()
    fireEvent.change(screen.getByLabelText('6-digit email code'), { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: /verify email/i }))
    expect(await screen.findByRole('heading', { name: 'Hello, Amina.' })).toBeInTheDocument()
    expect(localStorage.getItem('smartcare_token')).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('registers a doctor with a selected specialization', async () => {
    const user = { id: 8, username: 'doctoramina', email: 'doctor@example.test', first_name: 'Aminata', last_name: 'Kamara', role: 'doctor', phone: '', location: '' }
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ verification_required: true, email: user.email, code_delivery: 'terminal' }, 201))
      .mockResolvedValueOnce(jsonResponse({ user }))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
    stubBrowserFetch(fetchMock)
    render(<MemoryRouter initialEntries={['/register']}><App /></MemoryRouter>)

    fireEvent.change(await screen.findByLabelText('Account type'), { target: { value: 'doctor' } })
    fireEvent.change(screen.getByLabelText('Medical specialization'), { target: { value: 'General practice' } })
    fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Aminata' } })
    fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Kamara' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'doctor@example.test' } })
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'doctoramina' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'SafePass!234' } })
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'SafePass!234' } })
    fireEvent.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByText(/printed in the backend terminal/i)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('6-digit email code'), { target: { value: '654321' } })
    fireEvent.click(screen.getByRole('button', { name: /verify email/i }))
    expect(await screen.findByText('Publish availability')).toBeInTheDocument()
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({ role: 'doctor', specialization: 'General practice' })
  })

  it('registers a hospital or clinic as a facility account', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({ verification_required: true, email: 'clinic@example.test', code_delivery: 'terminal' }, 201))
    stubBrowserFetch(fetchMock)
    render(<MemoryRouter initialEntries={['/register']}><App /></MemoryRouter>)
    fireEvent.change(await screen.findByLabelText('Account type'), { target: { value: 'facility' } })
    fireEvent.change(screen.getByLabelText('Facility name'), { target: { value: 'Community Clinic' } })
    fireEvent.change(screen.getByLabelText('Facility type'), { target: { value: 'clinic' } })
    fireEvent.change(screen.getByLabelText('Facility address'), { target: { value: '12 Main Street' } })
    fireEvent.change(screen.getByLabelText('District / location'), { target: { value: 'Bo' } })
    fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Clinic' } })
    fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Owner' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'clinic@example.test' } })
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'clinicowner' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'SafePass!234' } })
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'SafePass!234' } })
    fireEvent.click(screen.getByRole('button', { name: /register facility/i }))
    expect(await screen.findByText(/printed in the backend terminal/i)).toBeInTheDocument()
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({ role: 'facility', facility_name: 'Community Clinic', facility_type: 'clinic', facility_location: 'Bo' })
  })

  it('lets a user request a password reset and submit a new password', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ detail: 'If an active account uses that email, a password reset code has been sent.', code_delivery: 'terminal' }))
      .mockResolvedValueOnce(jsonResponse({ detail: 'Your password has been reset. Please log in with your new password.' }))
    stubBrowserFetch(fetchMock)
    render(<MemoryRouter initialEntries={['/login']}><App /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: 'Forgot password?' }))
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'amina@example.test' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send reset code' }))
    expect(await screen.findByText(/printed in the backend terminal/i)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Reset code'), { target: { value: '123456' } })
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'NewStrongPass!982' } })
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'NewStrongPass!982' } })
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }))
    expect(await screen.findByText(/password has been reset/i)).toBeInTheDocument()
    expect(fetchMock).toHaveBeenLastCalledWith(expect.stringContaining('/auth/password-reset/confirm/'), expect.objectContaining({ method: 'POST' }))
    expect(screen.getByLabelText('Username')).toBeInTheDocument()
  })

  it('shows a clear login error for rejected credentials', async () => {
    stubBrowserFetch(vi.fn().mockResolvedValue(jsonResponse({ detail: 'Invalid username or password.' }, 400)))
    render(<MemoryRouter initialEntries={['/login']}><App /></MemoryRouter>)
    fireEvent.change(await screen.findByLabelText('Username'), { target: { value: 'amina' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong-password' } })
    fireEvent.click(screen.getByRole('button', { name: /log in/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid username or password.')
  })

  it('routes a doctor login to the doctor workspace', async () => {
    const user = { id: 2, username: 'doctor', email: 'doctor@example.test', first_name: 'Musa', last_name: 'Koroma', role: 'doctor', phone: '', location: '' }
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ user }))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
    stubBrowserFetch(fetchMock)

    render(<MemoryRouter initialEntries={['/login']}><App /></MemoryRouter>)
    fireEvent.change(await screen.findByLabelText('Username'), { target: { value: 'doctor' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'DoctorPass!234' } })
    fireEvent.click(screen.getByRole('button', { name: /log in/i }))

    expect(await screen.findByText('Publish availability')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Doctor workspace' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Professional profile' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Find a doctor' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Facilities' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Assess symptoms' })).not.toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('keeps health-assistant features out of the administrator workspace', async () => {
    const admin = { id: 1, username: 'admin', first_name: 'Admin', role: 'admin' }
    stubBrowserFetch(vi.fn(() => Promise.resolve(jsonResponse([]))), admin)

    render(<MemoryRouter initialEntries={['/dashboard']}><App /></MemoryRouter>)

    expect(await screen.findByRole('heading', { name: 'Welcome, Admin.' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'AI chat' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Doctor approvals' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Facility approvals' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Chat with SmartCare' })).not.toBeInTheDocument()
  })

  it('blocks administrators from opening the patient health assistant route directly', async () => {
    stubBrowserFetch(vi.fn(() => Promise.resolve(jsonResponse([]))), { id: 1, username: 'admin', first_name: 'Admin', role: 'admin' })

    render(<MemoryRouter initialEntries={['/chat']}><App /></MemoryRouter>)

    expect(await screen.findByRole('heading', { name: 'This page is not available for your account' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Chat with SmartCare' })).not.toBeInTheDocument()
  })

  it('announces new messages and chat errors accessibly', async () => {
    const patient = { id: 7, username: 'amina', first_name: 'Amina', role: 'patient' }
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ id: 44, messages: [] }))
      .mockResolvedValueOnce(jsonResponse({ message: { id: 45, sender: 'assistant', message: 'Please seek qualified care for urgent symptoms.', timestamp: new Date().toISOString() } }))
    stubBrowserFetch(fetchMock, patient)

    render(<MemoryRouter initialEntries={['/chat']}><App /></MemoryRouter>)

    const conversation = await screen.findByRole('log', { name: 'Conversation with SmartCare' })
    expect(conversation).toBeInTheDocument()
    fireEvent.change(await screen.findByLabelText('Message SmartCare'), { target: { value: 'I have a question.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }))
    expect(await screen.findByText('Please seek qualified care for urgent symptoms.')).toBeInTheDocument()
  })

  it('shows admin management tools on the administrator dashboard', async () => {
    const admin = { id: 1, username: 'admin', first_name: 'Admin', role: 'admin' }
    const stats = { total_users: 3, total_patients: 1, total_doctors: 1, verified_doctors: 1, total_facilities: 0, verified_facilities: 0, pending_facilities: 0, total_appointments: 0, pending_appointments: 0, completed_appointments: 0, symptom_assessments: 0, chat_sessions: 0 }
    const user = { id: 5, username: 'remove-me', email: 'remove@example.test', first_name: 'Remove', last_name: 'Me', role: 'patient', phone: '', location: '', is_active: true }
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/admin/dashboard/')) return Promise.resolve(jsonResponse(stats))
      if (url.endsWith('/admin/users/5/') && init?.method === 'DELETE') return Promise.resolve(jsonResponse(null, 204))
      if (url.includes('/admin/users/')) return Promise.resolve(jsonResponse([user]))
      return Promise.resolve(jsonResponse([]))
    })
    stubBrowserFetch(fetchMock, admin)
    vi.stubGlobal('confirm', vi.fn(() => true))

    render(<MemoryRouter initialEntries={['/dashboard']}><App /></MemoryRouter>)

    expect(await screen.findByRole('heading', { name: 'Welcome, Admin.' })).toBeInTheDocument()
    expect(await screen.findByText('Manage SmartCare data')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Admin dashboard' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /verify doctor profiles/i })).toHaveAttribute('href', '#doctor-verification')
    const facilitiesTab = screen.getByRole('tab', { name: 'Facilities' })
    expect(facilitiesTab).toHaveAttribute('aria-selected', 'true')
    expect(facilitiesTab).toHaveAttribute('aria-controls', 'admin-panel')
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'admin-tab-facilities')
    expect(screen.getByText('Facilities awaiting approval')).toBeInTheDocument()
    fireEvent.keyDown(facilitiesTab, { key: 'ArrowLeft' })
    expect(screen.getByRole('tab', { name: 'Doctor verification' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Doctor profile setup and verification')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Users' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Reset password for remove-me' }))
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'NewSafePass!456' } })
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'NewSafePass!456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save new password' }))
    expect(await screen.findByText('Password updated for @remove-me.')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/admin/users/5/'), expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ password: 'NewSafePass!456' }) }))
    fireEvent.click(await screen.findByRole('button', { name: 'Delete account remove-me' }))
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/admin/users/5/'), expect.objectContaining({ method: 'DELETE' }))
  })

  it('lets a patient start a private doctor conversation and send a message', async () => {
    const patient = { id: 7, username: 'amina', email: 'amina@example.test', first_name: 'Amina', last_name: 'Kamara', role: 'patient', phone: '', location: '' }
    const doctor = { id: 42, name: 'Dr Mariama Sesay', specialization: 'General practice', qualifications: '', photo_url: '', years_experience: 0, facility_name: '', location: 'Bo', availability: '', professional_description: '' }
    const message = { id: 3, sender: patient.id, sender_name: 'Amina Kamara', body: 'I would like to ask a question.', audio_url: null as string | null, created_at: '2026-10-05T10:00:00Z' }
    let conversation = { id: 9, doctor_id: doctor.id, doctor_name: doctor.name, patient_name: 'Amina Kamara', created_at: '2026-10-05T09:00:00Z', updated_at: '2026-10-05T10:00:00Z', last_message: null as typeof message | null, messages: [] as typeof message[] }
    let threads: typeof conversation[] = []
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/communications/conversations/')) {
        if (init?.method === 'POST') {
          threads = [conversation]
          return Promise.resolve(jsonResponse(conversation, 201))
        }
        return Promise.resolve(jsonResponse(threads))
      }
      if (url.includes('/communications/conversations/9/messages/') && init?.method === 'POST') {
        const outgoing = init.body instanceof FormData
          ? { ...message, id: 4, body: '', audio_url: '/communications/conversations/9/messages/4/audio/' }
          : message
        conversation = { ...conversation, last_message: outgoing, messages: [...conversation.messages, outgoing] }
        threads = [conversation]
        return Promise.resolve(jsonResponse(outgoing, 201))
      }
      if (url.endsWith('/doctors/')) return Promise.resolve(jsonResponse([doctor]))
      return Promise.resolve(jsonResponse([]))
    })
    stubBrowserFetch(fetchMock, patient)

    render(<MemoryRouter initialEntries={['/messages?doctor=42']}><App /></MemoryRouter>)
    expect(await screen.findByRole('option', { name: /Dr Mariama Sesay/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /open conversation/i }))
    expect(await screen.findByText('Conversation started')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /Dr Mariama Sesay/ })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.change(screen.getByRole('textbox', { name: 'Write a message' }), { target: { value: message.body } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(screen.getByText(message.body)).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/communications/conversations/9/messages/'), expect.objectContaining({ method: 'POST' }))
    const voiceFile = new File(['audio bytes'], 'question.ogg', { type: 'audio/ogg' })
    fireEvent.click(screen.getByRole('button', { name: 'Voice note' }))
    fireEvent.change(screen.getByLabelText('Choose audio file'), { target: { files: [voiceFile] } })
    expect(await screen.findByRole('button', { name: 'Load voice note' })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/communications/conversations/9/messages/'), expect.objectContaining({ method: 'POST', body: expect.any(FormData) }))
  })

  it('blocks doctors from patient-only symptom assessment pages', async () => {
    stubBrowserFetch(vi.fn(() => Promise.resolve(jsonResponse([]))), { id: 2, username: 'doctor', role: 'doctor' })

    render(<MemoryRouter initialEntries={['/assessment']}><App /></MemoryRouter>)

    expect(await screen.findByText('This page is not available for your account')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to my dashboard' })).toBeInTheDocument()
  })
})
