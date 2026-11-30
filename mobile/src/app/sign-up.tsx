import { Link, router } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, Text, View } from 'react-native'
import { AppScreen, BrandMark, colors, FormField, Notice, PageHeading, PrimaryButton } from '../components/ui'
import { api, RegistrationResponse } from '../lib/api'

export default function SignUpScreen() {
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [location, setLocation] = useState('')
  const [role, setRole] = useState<'patient' | 'doctor' | 'facility'>('patient')
  const [specialization, setSpecialization] = useState('')
  const [facilityName, setFacilityName] = useState('')
  const [facilityType, setFacilityType] = useState<'hospital' | 'clinic'>('hospital')
  const [facilityAddress, setFacilityAddress] = useState('')
  const [facilityLocation, setFacilityLocation] = useState('')
  const [facilityPhone, setFacilityPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    setError('')
    if (!name.trim() || !username.trim() || !email.trim() || !password) { setError('Please complete your name, username, email, and password.'); return }
    if (role === 'doctor' && !specialization.trim()) { setError('Enter your medical specialty to create a doctor account.'); return }
    if (role === 'facility' && (!facilityName.trim() || !facilityAddress.trim() || !facilityLocation.trim())) { setError('Enter the facility name, address, and location.'); return }
    if (password.length < 8) { setError('Your password must be at least 8 characters.'); return }
    if (password !== confirmPassword) { setError('The passwords do not match.'); return }
    const [first_name, ...lastParts] = name.trim().split(/\s+/)
    setBusy(true)
    try {
      const body = {
        username: username.trim(), email: email.trim(), password, confirm_password: confirmPassword,
        first_name, last_name: lastParts.join(' '), phone: phone.trim(), location: location.trim(), role,
        ...(role === 'doctor' ? { specialization: specialization.trim() } : {}),
        ...(role === 'facility' ? { facility_name: facilityName.trim(), facility_type: facilityType, facility_address: facilityAddress.trim(), facility_location: facilityLocation.trim(), facility_phone: facilityPhone.trim() } : {}),
      }
      const result = await api<RegistrationResponse>('auth/register/', { method: 'POST', body })
      router.replace({ pathname: '/verify-email', params: { username: username.trim(), email: result.email, delivery: result.code_delivery } })
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'We could not create your account.') }
    finally { setBusy(false) }
  }

  return <AppScreen>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ gap: 15 }}>
      <BrandMark />
      <PageHeading title="Create your account" subtitle="Choose the account type that fits you." />
      <Text accessibilityRole="header" style={{ color: colors.ink, fontWeight: '700' }}>I am signing up as</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Account type" style={{ flexDirection: 'row', gap: 7 }}>{(['patient', 'doctor', 'facility'] as const).map((option) => <Pressable key={option} onPress={() => setRole(option)} accessibilityRole="radio" accessibilityState={{ checked: role === option }} style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingVertical: 13, borderRadius: 13, backgroundColor: role === option ? colors.teal : colors.white, borderWidth: 1, borderColor: role === option ? colors.teal : colors.line }}><Text style={{ color: role === option ? colors.white : colors.ink, fontWeight: '700', fontSize: 12 }}>{option === 'facility' ? 'Hospital / clinic' : option === 'patient' ? 'Patient' : 'Doctor'}</Text></Pressable>)}</View>
      <FormField label="Full name" placeholder="Your name" value={name} onChangeText={setName} autoCapitalize="words" textContentType="name" />
      <FormField label="Username" placeholder="Choose a username" value={username} onChangeText={setUsername} textContentType="username" />
      <FormField label="Email address" placeholder="you@example.com" value={email} onChangeText={setEmail} keyboardType="email-address" textContentType="emailAddress" />
      <FormField label="Phone (optional)" placeholder="Phone number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" textContentType="telephoneNumber" />
      <FormField label="Location (optional)" placeholder="City or area" value={location} onChangeText={setLocation} autoCapitalize="words" />
      {role === 'doctor' && <><FormField label="Medical specialty" placeholder="For example, pediatrics" value={specialization} onChangeText={setSpecialization} autoCapitalize="words" /><Notice text="Doctor accounts require administrator review before appearing in the care directory." /></>}
      {role === 'facility' && <>
        <FormField label="Hospital or clinic name" placeholder="Official facility name" value={facilityName} onChangeText={setFacilityName} />
        <Text accessibilityRole="header" style={{ color: colors.ink, fontWeight: '700' }}>Facility type</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Facility type" style={{ flexDirection: 'row', gap: 8 }}>{(['hospital', 'clinic'] as const).map((type) => <Pressable key={type} onPress={() => setFacilityType(type)} accessibilityRole="radio" accessibilityState={{ checked: facilityType === type }} style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: facilityType === type ? colors.teal : colors.white }}><Text style={{ color: facilityType === type ? colors.white : colors.ink, fontWeight: '700' }}>{type === 'hospital' ? 'Hospital' : 'Clinic'}</Text></Pressable>)}</View>
        <FormField label="Facility address" placeholder="Street address" value={facilityAddress} onChangeText={setFacilityAddress} />
        <FormField label="District / location" placeholder="For example, Freetown" value={facilityLocation} onChangeText={setFacilityLocation} />
        <FormField label="Facility phone (optional)" placeholder="Official contact number" value={facilityPhone} onChangeText={setFacilityPhone} keyboardType="phone-pad" />
        <Notice text="Facility profiles are hidden until an administrator reviews and verifies the submitted information." />
      </>}
      <FormField label="Password" placeholder="At least 8 characters" value={password} onChangeText={setPassword} secureTextEntry textContentType="newPassword" />
      <FormField label="Confirm password" placeholder="Enter the password again" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry textContentType="newPassword" />
      {!!error && <Notice text={error} danger />}
      <PrimaryButton title={role === 'facility' ? 'Register facility' : `Create ${role} account`} onPress={() => void submit()} busy={busy} />
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 5 }}><Text style={{ color: colors.muted }}>Already have an account?</Text><Link href="/sign-in" style={{ color: colors.teal, fontWeight: '700' }}>Sign in</Link></View>
      <Notice text="We’ll send a verification code to your email before activating your account." />
    </KeyboardAvoidingView>
  </AppScreen>
}
