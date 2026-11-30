import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, RefreshControl, ScrollView, Text, View } from 'react-native'
import { AppScreen, colors, FormField, Notice, PageHeading, PrimaryButton, SectionCard, TextAction } from '../../components/ui'
import { api } from '../../lib/api'
import { useSession } from '../../lib/session'
import { useRefreshOnFocus } from '../../lib/useRefreshOnFocus'

type Appointment = { id: number; patient_name: string; doctor_name: string; specialization: string; facility_name: string; appointment_date: string; start_time: string; reason: string; status: string }
type Slot = { id: number; appointment_date: string; start_time: string; enabled: boolean; booked: boolean }

export default function VisitsScreen() {
  const { token, user } = useSession()
  const doctorMode = user?.role === 'doctor'
  const [items, setItems] = useState<Appointment[]>([])
  const [slots, setSlots] = useState<Slot[]>([])
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!token) return
    setError('')
    try {
      const appointments = await api<Appointment[]>('appointments/', { token })
      setItems(appointments)
      if (doctorMode) setSlots(await api<Slot[]>('appointments/slots/?manage=true', { token }))
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not load appointment information.') }
    finally { setLoading(false) }
  }, [doctorMode, token])
  useEffect(() => { void load() }, [load])
  useRefreshOnFocus(load)

  async function updateStatus(appointment: Appointment, status: string) {
    if (!token) return
    setBusy(true); setError(''); setNotice('')
    try {
      await api(`appointments/${appointment.id}/status/`, { method: 'PATCH', token, body: { status } })
      setNotice(`Appointment marked ${status}.`)
      await load()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not update this appointment.') }
    finally { setBusy(false) }
  }

  async function addSlot() {
    if (!token) return
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) { setError('Enter a date as YYYY-MM-DD and time as HH:MM.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      await api('appointments/slots/', { method: 'POST', token, body: { appointment_date: date, start_time: time } })
      setDate(''); setTime(''); setNotice('Availability added and shared with patients.')
      await load()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not add availability.') }
    finally { setBusy(false) }
  }

  async function toggleSlot(slot: Slot) {
    if (!token) return
    setBusy(true); setError(''); setNotice('')
    try {
      await api(`appointments/slots/${slot.id}/`, { method: 'PATCH', token, body: { enabled: !slot.enabled } })
      setNotice('Availability updated.')
      await load()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not update availability.') }
    finally { setBusy(false) }
  }

  function askUpdate(appointment: Appointment, status: string) {
    const verb = status === 'confirmed' ? 'Confirm' : status === 'rejected' ? 'Decline' : status === 'completed' ? 'Mark complete' : 'Cancel'
    Alert.alert(`${verb} appointment?`, `${appointment.patient_name} · ${appointment.appointment_date} at ${appointment.start_time.slice(0, 5)}`, [
      { text: 'Keep as is', style: 'cancel' },
      { text: verb, style: status === 'rejected' || status === 'cancelled' ? 'destructive' : 'default', onPress: () => { void updateStatus(appointment, status) } },
    ])
  }

  return <AppScreen scroll={false}>
    <View style={{ padding: 20, gap: 12 }}><PageHeading title={doctorMode ? 'Doctor workspace' : 'My visits'} subtitle={doctorMode ? 'Manage appointment requests and availability.' : 'Your appointment requests and current status.'} />{error ? <Notice text={error} danger /> : null}{notice ? <Notice text={notice} /> : null}</View>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, gap: 13 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => { setLoading(true); void load() }} tintColor={colors.teal} />}>
      {doctorMode && <View style={{ padding: 16, gap: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 17 }}>
        <Text accessibilityRole="header" style={{ color: colors.ink, fontWeight: '800', fontSize: 17 }}>Publish availability</Text>
        <FormField label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} placeholder="2026-11-05" />
        <FormField label="Start time (HH:MM)" value={time} onChangeText={setTime} placeholder="09:30" />
        <PrimaryButton title="Add available time" onPress={() => { void addSlot() }} busy={busy} />
        <Text style={{ color: colors.muted, fontSize: 12 }}>Only verified, active doctor profiles can publish bookable times.</Text>
      </View>}
      {doctorMode && <>
        <Text accessibilityRole="header" style={{ color: colors.ink, fontSize: 18, fontWeight: '800', marginTop: 6 }}>Your availability</Text>
        {slots.map((slot) => <View key={slot.id} style={{ padding: 14, gap: 8, backgroundColor: colors.white, borderRadius: 15, borderWidth: 1, borderColor: colors.line }}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>{slot.appointment_date} · {slot.start_time.slice(0, 5)}</Text>
          <Text accessibilityLiveRegion="polite" style={{ color: colors.muted }}>{slot.booked ? 'Booked' : slot.enabled ? 'Available to patients' : 'Unavailable'}</Text>
          {!slot.booked && <TextAction title={slot.enabled ? 'Disable time' : 'Enable time'} disabled={busy} onPress={() => { void toggleSlot(slot) }} />}
        </View>)}
        {slots.length === 0 && <SectionCard title="No future times" detail="Add a date and time above to let patients request appointments." icon="▦" />}
      </>}
      <Text accessibilityRole="header" style={{ color: colors.ink, fontSize: 18, fontWeight: '800', marginTop: 6 }}>{doctorMode ? 'Patient requests' : 'Appointment status'}</Text>
      {loading && items.length === 0 ? <ActivityIndicator accessibilityLabel="Loading appointments" color={colors.teal} /> : items.map((item) => <View key={item.id} style={{ padding: 16, gap: 8, backgroundColor: colors.white, borderRadius: 16, borderColor: colors.line, borderWidth: 1 }}>
        <Text accessibilityRole="header" style={{ fontSize: 16, fontWeight: '800', color: colors.ink }}>{doctorMode ? item.patient_name : item.doctor_name}</Text>
        {!doctorMode && <Text style={{ color: colors.teal, fontWeight: '600' }}>{item.specialization}</Text>}
        <Text style={{ color: colors.ink }}>{item.appointment_date} · {item.start_time.slice(0, 5)}</Text>
        {!!item.facility_name && <Text style={{ color: colors.muted }}>{item.facility_name}</Text>}
        <Text style={{ color: colors.muted }}>Status: {item.status}</Text>
        <Text style={{ color: colors.ink }}>{item.reason}</Text>
        {doctorMode && item.status === 'pending' && <View style={{ flexDirection: 'row', gap: 16 }}><TextAction title="Confirm" disabled={busy} onPress={() => askUpdate(item, 'confirmed')} /><TextAction title="Decline" disabled={busy} onPress={() => askUpdate(item, 'rejected')} /></View>}
        {doctorMode && item.status === 'confirmed' && <View style={{ flexDirection: 'row', gap: 16 }}><TextAction title="Mark completed" disabled={busy} onPress={() => askUpdate(item, 'completed')} /><TextAction title="Cancel" disabled={busy} onPress={() => askUpdate(item, 'cancelled')} /></View>}
        {!doctorMode && ['pending', 'confirmed'].includes(item.status) && <TextAction title="Cancel appointment" disabled={busy} onPress={() => askUpdate(item, 'cancelled')} />}
      </View>)}
      {!loading && items.length === 0 && <SectionCard title={doctorMode ? 'No appointment requests' : 'No visits yet'} detail={doctorMode ? 'New patient requests will appear here.' : 'When you request a visit, it will appear here.'} icon="▦" />}
    </ScrollView>
  </AppScreen>
}
