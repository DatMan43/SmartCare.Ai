import { router } from 'expo-router'
import * as Notifications from 'expo-notifications'
import { useEffect, useState } from 'react'
import { Platform, Text } from 'react-native'
import { AppScreen, colors, FormField, Notice, PageHeading, PrimaryButton } from '../../components/ui'
import { api } from '../../lib/api'
import { useSession } from '../../lib/session'
import { disablePushNotifications, enablePushNotifications, hasRegisteredPushToken } from '../../lib/notifications'

export default function ProfileScreen() {
  const { user, updateProfile, signOut } = useSession()
  const { token } = useSession()
  const [firstName, setFirstName] = useState(user?.first_name ?? '')
  const [lastName, setLastName] = useState(user?.last_name ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [location, setLocation] = useState(user?.location ?? '')
  const [birthDate, setBirthDate] = useState(user?.date_of_birth ?? '')
  const [gender, setGender] = useState(user?.gender ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const [professional, setProfessional] = useState({ specialization: '', qualifications: '', years_experience: 0, photo_url: '', professional_description: '', availability: '' })
  const [professionalError, setProfessionalError] = useState('')
  const [professionalSaved, setProfessionalSaved] = useState('')
  const [professionalBusy, setProfessionalBusy] = useState(false)
  const [notificationsEnabled, setNotificationsEnabled] = useState(false)
  const [notificationBusy, setNotificationBusy] = useState(false)
  const [notificationError, setNotificationError] = useState('')
  const [notificationNotice, setNotificationNotice] = useState('')

  useEffect(() => {
    if (Platform.OS === 'web') return
    void Notifications.getPermissionsAsync().then(async (permission) => {
      setNotificationsEnabled(permission.granted && await hasRegisteredPushToken())
    }).catch((reason: unknown) => setNotificationError(reason instanceof Error ? reason.message : 'Could not check notification permissions.'))
  }, [])

  useEffect(() => {
    if (user?.role !== 'doctor' || !token) return
    void api<typeof professional & { verified: boolean }>('doctors/me/', { token }).then((profile) => setProfessional((current) => ({ ...current, ...profile }))).catch((reason: unknown) => setProfessionalError(reason instanceof Error ? reason.message : 'Could not load professional profile.'))
  }, [user?.role, token])

  useEffect(() => {
    setFirstName(user?.first_name ?? '')
    setLastName(user?.last_name ?? '')
    setEmail(user?.email ?? '')
    setPhone(user?.phone ?? '')
    setLocation(user?.location ?? '')
    setBirthDate(user?.date_of_birth ?? '')
    setGender(user?.gender ?? '')
  }, [user])

  async function save() {
    setBusy(true); setError(''); setSaved('')
    if (birthDate && !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
      setError('Enter date of birth as YYYY-MM-DD, or leave it blank.')
      setBusy(false)
      return
    }
    try {
      await updateProfile({ first_name: firstName.trim(), last_name: lastName.trim(), email: email.trim(), phone: phone.trim(), location: location.trim(), date_of_birth: birthDate.trim() || null, gender: gender.trim() })
      setSaved('Your profile has been updated.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'We could not update your profile.')
    } finally { setBusy(false) }
  }

  async function leave() { setBusy(true); await signOut(); setBusy(false); router.replace('/sign-in') }

  async function saveProfessional() {
    if (!token) return
    setProfessionalBusy(true); setProfessionalError(''); setProfessionalSaved('')
    try {
      const result = await api<typeof professional & { verified: boolean }>('doctors/me/', { method: 'PATCH', token, body: { ...professional, years_experience: Number(professional.years_experience) } })
      setProfessional((current) => ({ ...current, ...result }))
      setProfessionalSaved('Professional information saved. Verification is managed by SmartCare administrators.')
    } catch (reason) { setProfessionalError(reason instanceof Error ? reason.message : 'Could not save professional information.') }
    finally { setProfessionalBusy(false) }
  }

  async function toggleNotifications() {
    if (!token) return
    setNotificationBusy(true); setNotificationError(''); setNotificationNotice('')
    try {
      if (notificationsEnabled) {
        await disablePushNotifications(token)
        setNotificationsEnabled(false)
        setNotificationNotice('SmartCare notifications were disabled on this device.')
      } else if (await enablePushNotifications(token)) {
        setNotificationsEnabled(true)
        setNotificationNotice('SmartCare notifications are enabled on this device.')
      } else {
        setNotificationError('Notifications are blocked. Allow them for SmartCare in your device settings, then try again.')
      }
    } catch (reason) {
      setNotificationError(reason instanceof Error ? reason.message : 'Could not update notification settings.')
    } finally { setNotificationBusy(false) }
  }

  return <AppScreen>
    <PageHeading title="Your profile" subtitle="Update the contact details on your SmartCare account." />
    <Text style={{ color: colors.muted, fontSize: 14 }}>Username: <Text style={{ color: colors.ink, fontWeight: '700' }}>{user?.username}</Text></Text>
    <Text style={{ color: colors.muted, fontSize: 14 }}>Account type: <Text style={{ color: colors.ink, fontWeight: '700' }}>{user?.role ?? 'Patient'}</Text></Text>
    <FormField label="First name" value={firstName} onChangeText={setFirstName} autoCapitalize="words" textContentType="givenName" />
    <FormField label="Last name" value={lastName} onChangeText={setLastName} autoCapitalize="words" textContentType="familyName" />
    <FormField label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" textContentType="emailAddress" />
    <FormField label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" textContentType="telephoneNumber" />
    <FormField label="Location" value={location} onChangeText={setLocation} autoCapitalize="words" />
    <FormField label="Date of birth (optional, YYYY-MM-DD)" value={birthDate} onChangeText={setBirthDate} placeholder="1990-01-31" keyboardType="numbers-and-punctuation" />
    <FormField label="Gender (optional)" value={gender} onChangeText={setGender} />
    {error ? <Notice text={error} danger /> : null}
    {saved ? <Notice text={saved} /> : null}
    <PrimaryButton title="Save profile changes" onPress={() => { void save() }} busy={busy} />
    {user?.role === 'doctor' ? <>
      <PageHeading title="Professional profile" subtitle="Maintain the clinical information shown to patients after administrator verification." />
      <FormField label="Specialization" value={professional.specialization} onChangeText={(specialization) => setProfessional((current) => ({ ...current, specialization }))} />
      <FormField label="Qualifications" value={professional.qualifications} onChangeText={(qualifications) => setProfessional((current) => ({ ...current, qualifications }))} multiline />
      <FormField label="Years of experience" value={String(professional.years_experience)} onChangeText={(value) => setProfessional((current) => ({ ...current, years_experience: Number(value.replace(/\D/g, '').slice(0, 3)) }))} keyboardType="number-pad" />
      <FormField label="Profile photo URL" value={professional.photo_url} onChangeText={(photo_url) => setProfessional((current) => ({ ...current, photo_url }))} keyboardType="url" autoCapitalize="none" />
      <FormField label="Professional description" value={professional.professional_description} onChangeText={(professional_description) => setProfessional((current) => ({ ...current, professional_description }))} multiline />
      <FormField label="Availability information" value={professional.availability} onChangeText={(availability) => setProfessional((current) => ({ ...current, availability }))} />
      {professionalError ? <Notice text={professionalError} danger /> : null}
      {professionalSaved ? <Notice text={professionalSaved} /> : null}
      <PrimaryButton title="Save professional information" onPress={() => { void saveProfessional() }} busy={professionalBusy} />
    </> : null}
    {Platform.OS !== 'web' ? <>
      <PageHeading title="Notifications" subtitle="Receive alerts for new care messages and appointment updates." />
      {notificationError ? <Notice text={notificationError} danger /> : null}
      {notificationNotice ? <Notice text={notificationNotice} /> : null}
      <PrimaryButton title={notificationsEnabled ? 'Disable notifications on this device' : 'Enable notifications'} onPress={() => { void toggleNotifications() }} busy={notificationBusy} />
      <Notice text="Notification previews never include message text, symptoms, or other private health details." />
    </> : null}
    <PrimaryButton title="Sign out" onPress={() => { void leave() }} busy={busy} />
    <Notice text="Your sign-in token is stored in the phone’s secure storage and removed when you sign out." />
  </AppScreen>
}
