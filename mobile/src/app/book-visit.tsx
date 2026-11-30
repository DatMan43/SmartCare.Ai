import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { AppScreen, colors, FormField, Notice, PageHeading, PrimaryButton, SectionCard } from '../components/ui'
import { api } from '../lib/api'
import { useSession } from '../lib/session'

type Slot = { id: number; doctor: number; doctor_name: string; specialization: string; facility_name: string; appointment_date: string; start_time: string; booked: boolean }
type Appointment = { id: number }

export default function BookVisitScreen() {
  const params = useLocalSearchParams<{ doctorId?: string; doctorName?: string; specialization?: string }>()
  const { token } = useSession()
  const doctorId = Number(params.doctorId)
  const doctorName = typeof params.doctorName === 'string' ? params.doctorName : 'Care provider'
  const specialization = typeof params.specialization === 'string' ? params.specialization : ''
  const [slots, setSlots] = useState<Slot[]>([])
  const [selected, setSelected] = useState<number | null>(null)
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => {
    try { setSlots((await api<Slot[]>(`appointments/slots/?doctor=${doctorId}`)).filter((slot) => !slot.booked)) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not load available times.') }
  }, [doctorId])
  useEffect(() => { if (doctorId) void load(); else setError('The doctor selection is missing.') }, [doctorId, load])

  async function submit() {
    if (!selected) { setError('Choose an available appointment time.'); return }
    if (!reason.trim()) { setError('Please tell the provider the reason for your visit.'); return }
    setError(''); setBusy(true)
    try { await api<Appointment>('appointments/', { method: 'POST', token: token ?? undefined, body: { slot: selected, reason: reason.trim() } }); setMessage('Your appointment request has been sent. The provider must confirm it.'); setSelected(null) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not request this appointment.') }
    finally { setBusy(false) }
  }

  return <AppScreen>
    <PageHeading title="Request a visit" subtitle={`${doctorName}${specialization ? ` · ${specialization}` : ''}`} />
    <Text accessibilityRole="header" style={{ color: colors.ink, fontSize: 14, fontWeight: '700' }}>Available times</Text>
    {slots.length === 0 ? <SectionCard title="No times available" detail="This provider has no open times at the moment. Please check again later." icon="▦" /> : <View accessibilityRole="radiogroup" accessibilityLabel="Available appointment times" style={{ gap: 8 }}>{slots.map((slot) => <Pressable key={slot.id} onPress={() => setSelected(slot.id)} accessibilityRole="radio" accessibilityState={{ checked: selected === slot.id }} style={{ minHeight: 52, justifyContent: 'center', padding: 14, borderRadius: 14, borderWidth: 1, borderColor: selected === slot.id ? colors.teal : colors.line, backgroundColor: selected === slot.id ? colors.softTeal : colors.white }}><Text style={{ color: colors.ink, fontWeight: '700' }}>{slot.appointment_date} · {slot.start_time}</Text>{!!slot.facility_name && <Text style={{ color: colors.muted, marginTop: 4 }}>{slot.facility_name}</Text>}</Pressable>)}</View>}
    <FormField label="Reason for visit" placeholder="Briefly describe what you need help with" value={reason} onChangeText={setReason} multiline numberOfLines={3} textAlignVertical="top" />
    {!!error && <Notice text={error} danger />}{!!message && <Notice text={message} />}
    <PrimaryButton title="Send appointment request" onPress={() => void submit()} busy={busy} />
    <Notice text="This is a request, not a confirmed appointment. You’ll see the current status in My visits." />
  </AppScreen>
}
