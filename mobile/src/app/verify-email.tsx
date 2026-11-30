import { Link, router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, View } from 'react-native'
import { AppScreen, BrandMark, colors, FormField, Notice, PageHeading, PrimaryButton, TextAction } from '../components/ui'
import { api, PasswordResetResponse } from '../lib/api'
import { useSession } from '../lib/session'

export default function VerifyEmailScreen() {
  const params = useLocalSearchParams<{ username?: string; email?: string; delivery?: string }>()
  const { verify } = useSession()
  const username = typeof params.username === 'string' ? params.username : ''
  const email = typeof params.email === 'string' ? params.email : ''
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState('')

  async function submit() {
    setError('')
    if (!username || !/^\d{6}$/.test(code)) { setError('Enter the six-digit code from your email.'); return }
    setBusy(true)
    try { await verify(username, code); router.replace('/(tabs)') }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'We could not verify your email.') }
    finally { setBusy(false) }
  }

  async function resend() {
    setError(''); setBusy(true)
    try {
      const result = await api<PasswordResetResponse>('auth/resend-email-code/', { method: 'POST', body: { email } })
      setSent(result.code_delivery === 'terminal' ? 'A new code was generated. Check the backend Terminal.' : 'If your account is awaiting verification, a new code was sent to your email.')
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not resend the code.') }
    finally { setBusy(false) }
  }

  return <AppScreen>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ gap: 18 }}>
      <BrandMark />
      <PageHeading title="Verify your email" subtitle={email ? `Enter the code sent to ${email}.` : 'Enter the six-digit code sent to your email address.'} />
      {params.delivery === 'terminal' && <Notice text="Development email is set to terminal delivery. Find the complete latest SmartCare email in the window running Django." />}
      <FormField label="6-digit code" placeholder="000000" value={code} onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" textContentType="oneTimeCode" maxLength={6} />
      {!!error && <Notice text={error} danger />}
      {!!sent && <Notice text={sent} />}
      <PrimaryButton title="Verify and sign in" onPress={() => void submit()} busy={busy} />
      <View style={{ alignItems: 'center' }}><TextAction title="Resend code" disabled={busy} onPress={() => void resend()} /></View>
      <View style={{ alignItems: 'center' }}><Link href="/sign-in" style={{ color: colors.teal, fontWeight: '700' }}>Back to sign in</Link></View>
    </KeyboardAvoidingView>
  </AppScreen>
}
