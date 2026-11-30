import { Link, router } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform } from 'react-native'
import { AppScreen, BrandMark, FormField, Notice, PageHeading, PrimaryButton } from '../components/ui'
import { api, PasswordResetResponse } from '../lib/api'

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    setError('')
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setError('Enter a valid email address.'); return }
    setBusy(true)
    try {
      const result = await api<PasswordResetResponse>('auth/password-reset/request/', { method: 'POST', body: { email: email.trim() } })
      router.push({ pathname: '/reset-password', params: { email: email.trim(), delivery: result.code_delivery ?? '' } })
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'We could not send a reset code.') }
    finally { setBusy(false) }
  }

  return <AppScreen>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ gap: 18 }}>
      <BrandMark />
      <PageHeading title="Reset your password" subtitle="Enter your account email and we’ll send a six-digit reset code." />
      <FormField label="Email address" placeholder="you@example.com" value={email} onChangeText={setEmail} keyboardType="email-address" textContentType="emailAddress" />
      {!!error && <Notice text={error} danger />}
      <PrimaryButton title="Send reset code" onPress={() => void submit()} busy={busy} />
      <Notice text="For your security, the server may show the same confirmation whether or not the address has an active account." />
      <Link href="/sign-in" style={{ color: '#127c72', fontWeight: '700', textAlign: 'center' }}>Back to sign in</Link>
    </KeyboardAvoidingView>
  </AppScreen>
}
