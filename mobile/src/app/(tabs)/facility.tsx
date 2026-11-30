import { useEffect, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import * as Location from 'expo-location'
import { AppScreen, colors, FormField, Notice, PageHeading, PrimaryButton } from '../../components/ui'
import { api } from '../../lib/api'
import { useSession } from '../../lib/session'

type FacilityProfile = {
  id: number
  name: string
  facility_type: 'hospital' | 'clinic' | 'health_centre' | 'other'
  address: string
  location: string
  latitude: number | null
  longitude: number | null
  phone: string
  services: string[]
  opening_hours: string
  emergency_available: boolean
  verified: boolean
}

export default function FacilityWorkspace() {
  const { token } = useSession()
  const [facility, setFacility] = useState<FacilityProfile | null>(null)
  const [name, setName] = useState('')
  const [type, setType] = useState<'hospital' | 'clinic'>('hospital')
  const [address, setAddress] = useState('')
  const [location, setLocation] = useState('')
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [phone, setPhone] = useState('')
  const [services, setServices] = useState('')
  const [hours, setHours] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    if (token) void api<FacilityProfile>('facilities/me/', { token }).then((result) => {
      if (!active) return
      setFacility(result); setName(result.name); setType(result.facility_type === 'clinic' ? 'clinic' : 'hospital'); setAddress(result.address); setLocation(result.location)
      setLatitude(result.latitude == null ? '' : String(result.latitude)); setLongitude(result.longitude == null ? '' : String(result.longitude)); setPhone(result.phone); setServices(result.services.join(', ')); setHours(result.opening_hours)
    }).catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Could not load facility profile.') })
    return () => { active = false }
  }, [token])

  async function captureCurrentLocation() {
    setError(''); setNotice('')
    try {
      const permission = await Location.requestForegroundPermissionsAsync()
      if (!permission.granted) { setError('Location access was not granted. Enter coordinates manually instead.'); return }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
      setLatitude(position.coords.latitude.toFixed(6))
      setLongitude(position.coords.longitude.toFixed(6))
      setNotice('Coordinates captured. Make sure this phone is at the facility before saving.')
    } catch { setError('Could not read this device’s location. Enter coordinates manually or try again outside.') }
  }

  async function save() {
    setError(''); setNotice('')
    const parsedLatitude = latitude.trim() ? Number(latitude) : null
    const parsedLongitude = longitude.trim() ? Number(longitude) : null
    if ((parsedLatitude === null) !== (parsedLongitude === null) || (parsedLatitude !== null && (!Number.isFinite(parsedLatitude) || parsedLatitude < -90 || parsedLatitude > 90)) || (parsedLongitude !== null && (!Number.isFinite(parsedLongitude) || parsedLongitude < -180 || parsedLongitude > 180))) {
      setError('Enter valid latitude and longitude together, or leave both blank.'); return
    }
    setBusy(true)
    try {
      const updated = await api<FacilityProfile>('facilities/me/', { method: 'PATCH', token: token ?? undefined, body: {
        name: name.trim(), facility_type: type, address: address.trim(), location: location.trim(), latitude: parsedLatitude, longitude: parsedLongitude,
        phone: phone.trim(), services: services.split(',').map((item) => item.trim()).filter(Boolean), opening_hours: hours.trim(),
      } })
      setFacility(updated)
      setNotice(updated.verified ? 'Facility details saved.' : 'Details saved. An administrator must verify this listing before it appears in public search.')
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not save facility details.') }
    finally { setBusy(false) }
  }

  return <AppScreen>
    <PageHeading title="Facility workspace" subtitle="Keep your hospital or clinic listing accurate for people looking for care." />
    {facility && <Notice text={facility.verified ? 'Verified listing. Changes to your name, address, location, type, or map coordinates require administrator review and temporarily hide the listing.' : 'Awaiting administrator verification. Your facility will not appear in public search until approved.'} />}
    {!!error && <Notice text={error} danger />}
    {!!notice && <Notice text={notice} />}
    <FormField label="Official facility name" value={name} onChangeText={setName} />
    <Text style={{ color: colors.ink, fontWeight: '700' }}>Facility type</Text>
    <View accessibilityRole="radiogroup" accessibilityLabel="Facility type" style={{ flexDirection: 'row', gap: 9 }}>{(['hospital', 'clinic'] as const).map((item) => <Pressable key={item} onPress={() => setType(item)} accessibilityRole="radio" accessibilityState={{ checked: type === item }} style={{ flex: 1, minHeight: 48, borderRadius: 12, padding: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: type === item ? colors.teal : colors.white }}><Text style={{ color: type === item ? colors.white : colors.ink, fontWeight: '700' }}>{item === 'hospital' ? 'Hospital' : 'Clinic'}</Text></Pressable>)}</View>
    <FormField label="Street address" value={address} onChangeText={setAddress} />
    <FormField label="District / community" value={location} onChangeText={setLocation} />
    <FormField label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
    <FormField label="Services (comma separated)" value={services} onChangeText={setServices} />
    <FormField label="Opening hours" value={hours} onChangeText={setHours} />
    <PrimaryButton title="Use this phone’s current location" onPress={() => void captureCurrentLocation()} />
    <FormField label="Latitude" value={latitude} onChangeText={setLatitude} keyboardType="numbers-and-punctuation" placeholder="e.g. 8.4840" />
    <FormField label="Longitude" value={longitude} onChangeText={setLongitude} keyboardType="numbers-and-punctuation" placeholder="e.g. -13.2299" />
    <PrimaryButton title="Save facility details" onPress={() => void save()} busy={busy} disabled={!facility} />
    <Notice text="Only record coordinates when the device is physically at the correct facility. Incorrect map pins can direct people to the wrong place." />
  </AppScreen>
}
