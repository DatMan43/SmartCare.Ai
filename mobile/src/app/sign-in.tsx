import { Link, Redirect } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native'
import { AppScreen, BrandMark, colors, FormField, Notice, PageHeading, PrimaryButton, TextAction } from '../components/ui'
import { useSession } from '../lib/session'

export default function SignInScreen() {
  const { signIn, user } = useSession()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (user) return <Redirect href="/(tabs)" />

  async function submit() {
    setError('')
    if (!username.trim() || !password) { setError('Enter your username and password.'); return }
    setBusy(true)
    try { await signIn(username.trim(), password) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'We could not sign you in.') }
    finally { setBusy(false) }
  }

  return <AppScreen>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ gap: 17 }}>
      <BrandMark />
      <PageHeading title="Welcome back" subtitle="Sign in to continue to your SmartCare account." />
      <FormField label="Username" placeholder="Enter your username" value={username} onChangeText={setUsername} autoCapitalize="none" returnKeyType="next" textContentType="username" />
      <FormField label="Password" placeholder="Enter your password" value={password} onChangeText={setPassword} secureTextEntry returnKeyType="go" textContentType="password" onSubmitEditing={() => void submit()} />
      <View style={{ alignItems: 'flex-end', marginTop: -7 }}><Link href="/forgot-password" asChild><TextAction title="Forgot password?" onPress={() => {}} /></Link></View>
      {!!error && <Notice text={error} danger />}
      <PrimaryButton title="Sign in" onPress={() => void submit()} busy={busy} />
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 5, paddingTop: 4 }}><Text style={{ color: colors.muted }}>New to SmartCare?</Text><Link href="/sign-up" style={{ color: colors.teal, fontWeight: '700' }}>Create account</Link></View>
      <Notice text="SmartCare provides health information and care tools. It is not a substitute for professional medical advice or emergency care." />
    </KeyboardAvoidingView>
  </AppScreen>
}
