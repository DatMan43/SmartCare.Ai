import { Link, router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform } from 'react-native'
import { AppScreen, BrandMark, FormField, Notice, PageHeading, PrimaryButton } from '../components/ui'
import { api } from '../lib/api'

export default function ResetPasswordScreen() {
  const params = useLocalSearchParams<{ email?: string; delivery?: string }>()
  const email = typeof params.email === 'string' ? params.email : ''
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [complete, setComplete] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    setError(''); setComplete('')
    if (!/^\d{6}$/.test(code)) { setError('Enter the six-digit reset code.'); return }
    if (password.length < 8) { setError('Use a password with at least 8 characters.'); return }
    if (password !== confirmPassword) { setError('The passwords do not match.'); return }
    setBusy(true)
    try {
      const result = await api<{ detail: string }>('auth/password-reset/confirm/', { method: 'POST', body: { email, code, password, confirm_password: confirmPassword } })
      setComplete(result.detail)
      setTimeout(() => router.replace('/sign-in'), 1400)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not reset your password.') }
    finally { setBusy(false) }
  }

  return <AppScreen>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ gap: 17 }}>
      <BrandMark />
      <PageHeading title="Choose a new password" subtitle={`Enter the reset code sent to ${email || 'your account email'}.`} />
      {params.delivery === 'terminal' && <Notice text="Development email is set to terminal delivery. Find the complete latest reset email in the window running Django." />}
      <FormField label="6-digit reset code" placeholder="000000" value={code} onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} />
      <FormField label="New password" placeholder="At least 8 characters" value={password} onChangeText={setPassword} secureTextEntry textContentType="newPassword" />
      <FormField label="Confirm new password" placeholder="Enter it again" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry textContentType="newPassword" />
      {!!error && <Notice text={error} danger />}
      {!!complete && <Notice text={complete} />}
      <PrimaryButton title="Save new password" onPress={() => void submit()} busy={busy} />
      <Link href="/sign-in" style={{ color: '#127c72', fontWeight: '700', textAlign: 'center' }}>Back to sign in</Link>
    </KeyboardAvoidingView>
  </AppScreen>
}
