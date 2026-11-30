import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Linking, Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import * as Location from 'expo-location'
import { router } from 'expo-router'
import { WebView } from 'react-native-webview'
import { AppScreen, colors, FormField, Notice, PageHeading, SectionCard } from '../../components/ui'
import { api } from '../../lib/api'
import { fetchOpenMapFacilities, type OpenMapFacility } from '../../lib/openMapFacilities'
import { useSession } from '../../lib/session'

type Doctor = { id: number; name: string; specialization: string; facility_name: string; location: string; qualifications: string; years_experience: number }
type Facility = { id: number; name: string; facility_type: string; address: string; location: string; latitude: number | string | null; longitude: number | string | null; phone: string; emergency_available: boolean; source?: 'directory' | 'openstreetmap' }
type Coordinates = { latitude: number; longitude: number }

function distanceKm(from: Coordinates, to: Coordinates) {
  const radians = (degrees: number) => degrees * Math.PI / 180
  const latitudeDelta = radians(to.latitude - from.latitude)
  const longitudeDelta = radians(to.longitude - from.longitude)
  const value = Math.sin(latitudeDelta / 2) ** 2 + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * Math.sin(longitudeDelta / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value))
}

function facilitiesMapHtml(facilities: { name: string; facility_type: string; latitude: number; longitude: number }[]) {
  const markerData = JSON.stringify(facilities.map(({ name, facility_type, latitude, longitude }) => ({ name, facility_type, latitude, longitude }))).replace(/</g, '\\u003c')
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"><link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><style>html,body,#map{height:100%;margin:0} .leaflet-popup-content{font:14px -apple-system,BlinkMacSystemFont,sans-serif}</style></head><body><div id="map"></div><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script><script>const facilities=${markerData};const map=L.map('map').setView([8.46,-11.78],6);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap contributors'}).addTo(map);const points=[];facilities.forEach(f=>{const marker=L.marker([f.latitude,f.longitude]).addTo(map);const safeName=String(f.name).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const destination=encodeURIComponent(f.latitude+','+f.longitude);marker.bindPopup('<strong>'+safeName+'</strong><br>'+f.facility_type+'<br><a href="https://www.google.com/maps/dir/?api=1&amp;destination='+destination+'">Get directions</a>');points.push([f.latitude,f.longitude])});if(points.length)map.fitBounds(points,{padding:[20,20],maxZoom:12});</script></body></html>`
}

export default function CareScreen() {
  const { user } = useSession()
  const [tab, setTab] = useState<'doctors' | 'facilities'>('facilities')
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [facilities, setFacilities] = useState<Facility[]>([])
  const [openMapFacilities, setOpenMapFacilities] = useState<OpenMapFacility[]>([])
  const [openMapLoading, setOpenMapLoading] = useState(true)
  const [openMapError, setOpenMapError] = useState('')
  const [query, setQuery] = useState('')
  const [submittedQuery, setSubmittedQuery] = useState('')
  const [searchedTab, setSearchedTab] = useState<'doctors' | 'facilities' | null>(null)
  const [facilityType, setFacilityType] = useState<'all' | 'hospital' | 'clinic'>('all')
  const [facilityError, setFacilityError] = useState('')
  const [doctorError, setDoctorError] = useState('')
  const [locationError, setLocationError] = useState('')
  const [locationSettingsRequired, setLocationSettingsRequired] = useState(false)
  const [loading, setLoading] = useState(true)
  const [coordinates, setCoordinates] = useState<Coordinates | null>(null)

  const load = useCallback(async () => {
    setFacilityError(''); setDoctorError('')
    const [doctorResult, facilityResult] = await Promise.allSettled([api<Doctor[]>('doctors/'), api<Facility[]>('facilities/')])
    if (doctorResult.status === 'fulfilled') setDoctors(doctorResult.value)
    else setDoctorError(doctorResult.reason instanceof Error ? doctorResult.reason.message : 'Could not load doctors.')
    if (facilityResult.status === 'fulfilled') setFacilities(facilityResult.value)
    else setFacilityError(facilityResult.reason instanceof Error ? facilityResult.reason.message : 'Could not load facilities.')
    setLoading(false)
  }, [])

  useEffect(() => {
    let active = true
    const loadLists = async () => {
      const [doctorResult, facilityResult] = await Promise.allSettled([api<Doctor[]>('doctors/'), api<Facility[]>('facilities/')])
      if (!active) return
      if (doctorResult.status === 'fulfilled') setDoctors(doctorResult.value)
      else setDoctorError(doctorResult.reason instanceof Error ? doctorResult.reason.message : 'Could not load doctors.')
      if (facilityResult.status === 'fulfilled') setFacilities(facilityResult.value)
      else setFacilityError(facilityResult.reason instanceof Error ? facilityResult.reason.message : 'Could not load facilities.')
      setLoading(false)
    }
    void loadLists()
    return () => { active = false }
  }, [])

  const loadOpenMap = useCallback(async () => {
    setOpenMapLoading(true)
    setOpenMapError('')
    try { setOpenMapFacilities(await fetchOpenMapFacilities()) }
    catch (error) { setOpenMapError(error instanceof Error ? error.message : 'Could not load public map listings.') }
    finally { setOpenMapLoading(false) }
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => { void loadOpenMap() }, 0)
    return () => clearTimeout(timer)
  }, [loadOpenMap])

  const filteredDoctors = doctors.filter((item) => `${item.name} ${item.specialization} ${item.location}`.toLowerCase().includes(submittedQuery.trim().toLowerCase()))
  const showDoctorResults = searchedTab === 'doctors' && !!submittedQuery.trim()
  const allFacilities = useMemo(() => [...facilities.map((item) => ({ ...item, source: 'directory' as const })), ...openMapFacilities], [facilities, openMapFacilities])
  const filteredFacilities = useMemo(() => allFacilities
    .filter((item) => (facilityType === 'all' || item.facility_type === facilityType) && `${item.name} ${item.facility_type} ${item.location} ${item.address}`.toLowerCase().includes(submittedQuery.trim().toLowerCase()))
    .map((item) => {
      const latitude = item.latitude == null ? NaN : Number(item.latitude)
      const longitude = item.longitude == null ? NaN : Number(item.longitude)
      const distance = coordinates && Number.isFinite(latitude) && Number.isFinite(longitude) ? distanceKm(coordinates, { latitude, longitude }) : null
      return { item, latitude, longitude, distance }
    })
    .sort((first, second) => first.distance === null ? (second.distance === null ? 0 : 1) : second.distance === null ? -1 : first.distance - second.distance), [allFacilities, submittedQuery, facilityType, coordinates])
  const mappableFacilities = filteredFacilities.filter((facility) => Number.isFinite(facility.latitude) && Number.isFinite(facility.longitude))

  async function findNearby() {
    setLocationError('')
    setLocationSettingsRequired(false)
    try {
      const permission = await Location.requestForegroundPermissionsAsync()
      if (!permission.granted) {
        setLocationError(permission.canAskAgain
          ? 'Allow location access to sort facilities by distance. You can still search and view facilities on the map.'
          : 'Location access is turned off for SmartCare. Enable it in your phone settings to find nearby facilities.')
        setLocationSettingsRequired(!permission.canAskAgain)
        return
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
      setCoordinates({ latitude: position.coords.latitude, longitude: position.coords.longitude })
    } catch { setLocationError('Could not get your location. Check that Location Services are enabled, then try again.') }
  }

  async function openLocationSettings() {
    try { await Linking.openSettings() } catch { setLocationError('Open your phone settings, find SmartCare, and allow location access while using the app.') }
  }

  async function openDirections(destination: Coordinates) {
    const url = Platform.OS === 'ios'
      ? `https://maps.apple.com/?daddr=${destination.latitude},${destination.longitude}`
      : `https://www.google.com/maps/dir/?api=1&destination=${destination.latitude},${destination.longitude}`
    try { await Linking.openURL(url) } catch { setLocationError('Could not open the maps app on this device.') }
  }

  const visibleError = tab === 'facilities' ? facilityError : doctorError
  return <AppScreen scroll={false}>
    <View style={{ paddingHorizontal: 20, paddingTop: 16, gap: 15 }}><PageHeading title="Find care" subtitle={tab === 'doctors' ? 'Search for a doctor, then tap a result to message them.' : 'Search SmartCare and community-mapped hospitals and clinics across Sierra Leone. Map coverage may be incomplete.'} />
      <View accessibilityRole="radiogroup" accessibilityLabel="Care directory" style={{ flexDirection: 'row', gap: 9 }}>{(['facilities', 'doctors'] as const).map((item) => <Pressable key={item} onPress={() => setTab(item)} accessibilityRole="radio" accessibilityState={{ checked: tab === item }} style={{ minHeight: 48, justifyContent: 'center', borderRadius: 99, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: tab === item ? colors.teal : colors.white }}><Text style={{ color: tab === item ? colors.white : colors.ink, fontWeight: '700' }}>{item === 'doctors' ? 'Doctors' : 'Facilities'}</Text></Pressable>)}</View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 9 }}><View style={{ flex: 1 }}><FormField label={tab === 'facilities' ? 'Search hospitals and clinics' : 'Search doctors'} placeholder={tab === 'facilities' ? 'Name, hospital, clinic, or area' : 'Name, specialty, or location'} value={query} onChangeText={(value) => { setQuery(value); setSearchedTab(null) }} onSubmitEditing={() => { setSubmittedQuery(query.trim()); setSearchedTab(tab) }} returnKeyType="search" /></View><Pressable accessibilityRole="button" onPress={() => { setSubmittedQuery(query.trim()); setSearchedTab(tab) }} style={{ backgroundColor: colors.teal, borderRadius: 13, paddingVertical: 15, paddingHorizontal: 17, marginBottom: 1 }}><Text style={{ color: colors.white, fontWeight: '800' }}>Search</Text></Pressable></View>
      {tab === 'facilities' && <View accessibilityRole="radiogroup" accessibilityLabel="Facility type filter" style={{ flexDirection: 'row', gap: 8 }}>{(['all', 'hospital', 'clinic'] as const).map((item) => <Pressable key={item} accessibilityRole="radio" accessibilityState={{ checked: facilityType === item }} onPress={() => setFacilityType(item)} style={{ minHeight: 48, justifyContent: 'center', backgroundColor: facilityType === item ? colors.softTeal : colors.white, borderColor: facilityType === item ? colors.teal : colors.line, borderWidth: 1, borderRadius: 99, paddingVertical: 8, paddingHorizontal: 13 }}><Text style={{ color: facilityType === item ? colors.teal : colors.ink, fontWeight: '700', fontSize: 12 }}>{item === 'all' ? 'All' : item === 'hospital' ? 'Hospitals' : 'Clinics'}</Text></Pressable>)}</View>}
      {tab === 'facilities' && <Pressable accessibilityRole="button" accessibilityLabel="Find the nearest hospital or clinic" onPress={() => void findNearby()} style={{ alignSelf: 'flex-start', backgroundColor: colors.softTeal, borderRadius: 12, paddingHorizontal: 15, paddingVertical: 11 }}><Text style={{ color: colors.teal, fontWeight: '700' }}>{coordinates ? 'Refresh my location' : 'Find nearest hospital or clinic'}</Text></Pressable>}
      {tab === 'facilities' && openMapError ? <Notice text={`${openMapError} Registered facilities can still be searched below.`} danger /> : null}
      {!!visibleError && <Notice text={visibleError} danger />}
      {!!locationError && <Notice text={locationError} danger />}
      {locationSettingsRequired && <Pressable accessibilityRole="button" onPress={() => void openLocationSettings()} style={{ alignSelf: 'flex-start', backgroundColor: colors.teal, borderRadius: 12, paddingHorizontal: 15, paddingVertical: 11 }}><Text style={{ color: colors.white, fontWeight: '700' }}>Open location settings</Text></Pressable>}
    </View>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 12 }} refreshControl={<RefreshControl refreshing={loading || openMapLoading} onRefresh={() => { setLoading(true); void load(); void loadOpenMap() }} tintColor={colors.teal} />}>
      {tab === 'facilities' && <View style={{ overflow: 'hidden', borderRadius: 16, borderWidth: 1, borderColor: colors.line }}>
        <Text style={{ padding: 12, color: colors.ink, fontWeight: '800', backgroundColor: colors.white }}>{openMapLoading ? 'Loading public hospital and clinic map…' : `${mappableFacilities.length} facilities on the map`}</Text>
        <WebView source={{ html: facilitiesMapHtml(mappableFacilities.map(({ item, latitude, longitude }) => ({ name: item.name, facility_type: item.facility_type, latitude, longitude }))), baseUrl: 'https://www.openstreetmap.org' }} style={{ height: 280, backgroundColor: colors.canvas }} originWhitelist={['*']} javaScriptEnabled />
        <Text style={{ padding: 9, color: colors.muted, fontSize: 11, backgroundColor: colors.white }}>{mappableFacilities.length ? 'Map and community-submitted facility data © OpenStreetMap contributors' : 'Public OpenStreetMap view. Verified facility pins appear when coordinates are available.'}</Text>
      </View>}
      {tab === 'facilities' && openMapLoading && allFacilities.length === 0 && <ActivityIndicator color={colors.teal} />}
      {loading && doctors.length === 0 && facilities.length === 0 ? <ActivityIndicator color={colors.teal} /> : tab === 'doctors' ? showDoctorResults ? filteredDoctors.map((doctor) => <View key={doctor.id} style={{ gap: 8 }}><SectionCard title={doctor.name} detail={`${doctor.specialization}${doctor.facility_name ? ` · ${doctor.facility_name}` : ''}${doctor.location ? ` · ${doctor.location}` : ''}${user?.role === 'patient' ? ' · Tap to message' : ''}`} icon="+" onPress={user?.role === 'patient' ? () => router.push({ pathname: '/(tabs)/messages', params: { doctorId: String(doctor.id) } }) : undefined} />{user?.role === 'patient' && <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}><Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/(tabs)/messages', params: { doctorId: String(doctor.id) } })} style={{ paddingHorizontal: 15, paddingVertical: 9, borderRadius: 12, backgroundColor: colors.teal }}><Text style={{ color: colors.white, fontWeight: '700' }}>Message doctor</Text></Pressable><Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/book-visit', params: { doctorId: String(doctor.id), doctorName: doctor.name, specialization: doctor.specialization } })} style={{ paddingHorizontal: 15, paddingVertical: 9, borderRadius: 12, backgroundColor: colors.softTeal }}><Text style={{ color: colors.teal, fontWeight: '700' }}>View appointment times</Text></Pressable></View>}</View>) : <Text style={{ textAlign: 'center', color: colors.muted, padding: 24 }}>Search by doctor name, specialty, or location to show matches.</Text> : filteredFacilities.map(({ item, latitude, longitude, distance }) => <View key={item.id} style={{ gap: 7 }}><SectionCard title={item.name} detail={`${item.facility_type || 'Health facility'}${item.address ? ` · ${item.address}` : ''}${item.location ? ` · ${item.location}` : ''}${item.emergency_available ? ' · Emergency services listed' : ''}${distance !== null ? ` · ${distance < 1 ? `${Math.round(distance * 1000)} m` : `${distance.toFixed(1)} km`} away` : ''}${item.source === 'openstreetmap' ? ' · OpenStreetMap community listing' : ' · SmartCare listing'}`} icon="+" />{item.phone && <Text style={{ color: colors.muted, paddingHorizontal: 13 }}>{item.phone}</Text>}{Number.isFinite(latitude) && Number.isFinite(longitude) && <Pressable accessibilityRole="button" onPress={() => void openDirections({ latitude, longitude })} style={{ alignSelf: 'flex-end', paddingHorizontal: 15, paddingVertical: 9, borderRadius: 12, backgroundColor: colors.softTeal }}><Text style={{ color: colors.teal, fontWeight: '700' }}>Get directions</Text></Pressable>}</View>)}
      {!loading && tab === 'doctors' && showDoctorResults && filteredDoctors.length === 0 && <Text style={{ textAlign: 'center', color: colors.muted, padding: 24 }}>No verified doctors match that search.</Text>}
      {!loading && !openMapLoading && tab === 'facilities' && filteredFacilities.length === 0 && <Text style={{ textAlign: 'center', color: colors.muted, padding: 24 }}>No facilities match that search.</Text>}
      {!loading && tab === 'facilities' && filteredFacilities.length > 0 && !mappableFacilities.length && <Notice text="These facilities do not have verified map coordinates yet. Ask an administrator or facility owner to add a map pin." />}
    </ScrollView>
  </AppScreen>
}
