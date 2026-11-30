import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Text, View } from 'react-native'
import { AppScreen, colors, FormField, Notice, PageHeading, PrimaryButton, SectionCard } from '../../components/ui'
import { api } from '../../lib/api'
import { useSession } from '../../lib/session'

type Facility = {
  id: number
  name: string
  facility_type: string
  address: string
  location: string
  latitude: string | number | null
  longitude: string | number | null
  phone: string
  services: string[]
  opening_hours: string
  emergency_available: boolean
  verified: boolean
  active: boolean
}

export default function FacilityApprovalsScreen() {
  const { token, user } = useSession()
  const [facilities, setFacilities] = useState<Facility[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)

  const load = useCallback(async () => {
    if (!token) return
    setError('')
    try {
      const records = await api<Facility[]>('admin/facilities/', { token })
      setFacilities(records.sort((left, right) => Number(left.verified) - Number(right.verified) || left.name.localeCompare(right.name)))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load facility approvals.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    const timer = setTimeout(() => { void load() }, 0)
    return () => clearTimeout(timer)
  }, [load])

  async function updateFacility(facility: Facility, values: Partial<Facility>, success: string) {
    if (!token) return
    setBusyId(facility.id); setError(''); setNotice('')
    try {
      await api<Facility>(`admin/facilities/${facility.id}/`, { method: 'PATCH', token, body: values })
      setNotice(success)
      await load()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not update this facility.')
    } finally {
      setBusyId(null)
    }
  }

  if (user?.role !== 'admin') return <AppScreen><PageHeading title="Admin access required" subtitle="Facility approvals are only available to administrators." /></AppScreen>

  const awaiting = facilities.filter((facility) => !facility.verified && facility.active).length
  return <AppScreen>
    <PageHeading title="Facility approvals" subtitle="Review hospital and clinic details, save map coordinates, and approve listings for patient search." />
    <Notice text={`${awaiting} active ${awaiting === 1 ? 'facility is' : 'facilities are'} awaiting approval. Unverified facilities are hidden from patient search.`} />
    {error ? <Notice text={error} danger /> : null}
    {notice ? <Notice text={notice} /> : null}
    {loading ? <ActivityIndicator accessibilityLabel="Loading facility approvals" color={colors.teal} /> : facilities.length === 0 ? <SectionCard title="No facilities yet" detail="New hospital and clinic registrations appear here for review. Unapproved listings stay hidden from patient search." icon="⌖" /> : facilities.map((facility) => <FacilityReviewCard key={facility.id} facility={facility} busy={busyId === facility.id} onSaveCoordinates={(latitude, longitude) => updateFacility(facility, { latitude, longitude }, 'Map coordinates saved.')} onToggleApproval={() => updateFacility(facility, { verified: !facility.verified }, facility.verified ? 'Facility approval removed.' : 'Facility approved and now visible in patient search.')} onToggleActive={() => updateFacility(facility, { active: !facility.active }, facility.active ? 'Facility listing deactivated.' : 'Facility listing activated.')} />)}
  </AppScreen>
}

function FacilityReviewCard({ facility, busy, onSaveCoordinates, onToggleApproval, onToggleActive }: {
  facility: Facility
  busy: boolean
  onSaveCoordinates: (latitude: number | null, longitude: number | null) => void
  onToggleApproval: () => void
  onToggleActive: () => void
}) {
  const [latitude, setLatitude] = useState(String(facility.latitude ?? ''))
  const [longitude, setLongitude] = useState(String(facility.longitude ?? ''))
  const [coordinateError, setCoordinateError] = useState('')

  function save() {
    const latitudeValue = latitude.trim() ? Number(latitude) : null
    const longitudeValue = longitude.trim() ? Number(longitude) : null
    if ((latitudeValue === null) !== (longitudeValue === null) || (latitudeValue !== null && (!Number.isFinite(latitudeValue) || latitudeValue < -90 || latitudeValue > 90)) || (longitudeValue !== null && (!Number.isFinite(longitudeValue) || longitudeValue < -180 || longitudeValue > 180))) {
      setCoordinateError('Enter both valid coordinates, or leave both blank.')
      return
    }
    setCoordinateError('')
    onSaveCoordinates(latitudeValue, longitudeValue)
  }

  return <View style={{ padding: 16, backgroundColor: colors.white, borderRadius: 16, borderWidth: 1, borderColor: colors.line, gap: 9 }}>
    <Text accessibilityRole="header" style={{ color: colors.ink, fontWeight: '800', fontSize: 17 }}>{facility.name}</Text>
    <Text style={{ color: colors.muted }}>{facility.facility_type.replace('_', ' ')} · {facility.location || 'Location not provided'}</Text>
    {facility.address ? <Text style={{ color: colors.muted }}>{facility.address}</Text> : null}
    {facility.phone ? <Text style={{ color: colors.muted }}>Phone: {facility.phone}</Text> : null}
    {facility.services.length ? <Text style={{ color: colors.muted }}>Services: {facility.services.join(', ')}</Text> : null}
    <Text style={{ color: facility.verified ? colors.teal : '#9a6a16', fontWeight: '700' }}>{facility.verified ? 'Approved listing' : 'Needs administrator approval'} · {facility.active ? 'Active' : 'Inactive'}</Text>
    <FormField label="Latitude" value={latitude} onChangeText={setLatitude} keyboardType="numbers-and-punctuation" placeholder="e.g. 8.4840" />
    <FormField label="Longitude" value={longitude} onChangeText={setLongitude} keyboardType="numbers-and-punctuation" placeholder="e.g. -13.2299" />
    {coordinateError ? <Notice text={coordinateError} danger /> : null}
    {busy && <Text accessibilityRole="text" accessibilityLiveRegion="polite" style={{ color: colors.muted }}>Updating {facility.name}…</Text>}
    <PrimaryButton title="Save map coordinates" onPress={save} busy={busy} />
    <PrimaryButton title={facility.verified ? 'Remove approval' : 'Approve for patient search'} onPress={onToggleApproval} busy={busy} />
    <PrimaryButton title={facility.active ? 'Deactivate listing' : 'Reactivate listing'} onPress={onToggleActive} busy={busy} />
    <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>Check the facility location before approval. The listing appears in patient search only when it is both approved and active.</Text>
  </View>
}
