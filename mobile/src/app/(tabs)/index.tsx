import { useEffect, useState } from 'react'
import { Link, router } from 'expo-router'
import { Text, View } from 'react-native'
import { AppScreen, BrandMark, colors, Notice, PageHeading, SectionCard } from '../../components/ui'
import { useSession } from '../../lib/session'
import { api } from '../../lib/api'

type AdminStats = { total_users: number; total_patients: number; total_doctors: number; verified_doctors: number; total_facilities: number; verified_facilities: number; pending_facilities: number; total_appointments: number; pending_appointments: number; completed_appointments: number; symptom_assessments: number; chat_sessions: number }

export default function HomeScreen() {
  const { user } = useSession()
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [statsError, setStatsError] = useState('')
  useEffect(() => {
    if (user?.role !== 'admin') return
    void api<AdminStats>('admin/dashboard/').then(setStats).catch((reason) => setStatsError(reason instanceof Error ? reason.message : 'Could not load dashboard counts.'))
  }, [user?.role])
  const firstName = user?.first_name?.trim() || user?.username || 'there'
  const doctor = user?.role === 'doctor'
  const facility = user?.role === 'facility'
  const admin = user?.role === 'admin'
  return <AppScreen>
    <BrandMark />
    <PageHeading title={`Hello, ${firstName}`} subtitle={doctor ? 'Welcome to your SmartCare doctor workspace.' : facility ? 'Manage your healthcare facility listing.' : admin ? 'Manage SmartCare services and information.' : 'Your care and health tools, all in one place.'} />
    {!doctor && !admin && !facility && <View style={{ backgroundColor: colors.teal, borderRadius: 21, padding: 20, gap: 9, marginTop: 2 }}>
      <Text style={{ color: colors.white, fontSize: 19, fontWeight: '800' }}>How are you feeling?</Text>
      <Text style={{ color: '#e6f3f0', fontSize: 14, lineHeight: 21 }}>Start a private health check-in or find a care provider.</Text>
      <Link href="/(tabs)/check-in" style={{ color: colors.white, fontWeight: '700', marginTop: 4 }}>Start a check-in  ›</Link>
    </View>}
    {(doctor || facility || admin) && <Text style={{ color: colors.ink, fontSize: 18, fontWeight: '800', marginTop: 2 }}>{doctor ? 'Doctor workspace' : facility ? 'Facility workspace' : 'Administration'}</Text>}
    {doctor ? <>
      <SectionCard title="Appointments & availability" detail="Review patient requests, respond, and publish appointment times." icon="▦" onPress={() => router.push('/(tabs)/visits')} />
      <SectionCard title="Patient messages" detail="Read and reply to private patient conversations." icon="✉" onPress={() => router.push('/(tabs)/messages')} />
    </> : facility ? <>
      <SectionCard title="Manage facility listing" detail="Update your hospital or clinic details and map location. Changes to identity or coordinates require review." icon="⌂" onPress={() => router.push('/(tabs)/facility')} />
    </> : admin ? <>
      <View style={{ gap: 10, padding: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 16 }}>
        <Text style={{ color: colors.ink, fontWeight: '800', fontSize: 17 }}>Service overview</Text>
        {statsError ? <Text accessibilityRole="alert" style={{ color: colors.red }}>{statsError}</Text> : stats ? <Text accessibilityRole="text" accessibilityLiveRegion="polite" style={{ color: colors.muted, lineHeight: 22 }}>Users {stats.total_users} · Patients {stats.total_patients} · Doctors {stats.verified_doctors}/{stats.total_doctors} verified · Facilities {stats.verified_facilities}/{stats.total_facilities} verified ({stats.pending_facilities} awaiting approval) · Appointments {stats.total_appointments} ({stats.pending_appointments} pending) · Assessments {stats.symptom_assessments}</Text> : <Text accessibilityRole="text" accessibilityLiveRegion="polite" style={{ color: colors.muted }}>Loading live statistics…</Text>}
      </View>
      <SectionCard title="User accounts" detail="View and manage patient, doctor, and administrator accounts." icon="♙" onPress={() => router.push('/(tabs)/users')} />
      <SectionCard title="Health information" detail="Review the published health articles available to users." icon="i" onPress={() => router.push('/(tabs)/health')} />
      <SectionCard title="Facility approvals" detail="Review facility details and map pins before publishing them to patient search." icon="⌖" onPress={() => router.push('/(tabs)/facilities')} />
    </> : <SectionCard title="Health information" detail="Read published health articles." icon="i" onPress={() => router.push('/(tabs)/health')} />}
    <SectionCard title="My profile" detail="Update your contact and personal information." icon="◉" onPress={() => router.push('/(tabs)/profile')} />
    <Notice text="SmartCare is informational and does not provide a diagnosis. Seek emergency help for urgent or life-threatening symptoms." />
  </AppScreen>
}
