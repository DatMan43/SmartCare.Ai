export type OpenMapFacility = {
  id: number
  name: string
  facility_type: 'hospital' | 'clinic'
  address: string
  location: string
  latitude: number
  longitude: number
  phone: string
  emergency_available: boolean
  source: 'openstreetmap'
}

type OpenStreetMapElement = {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}

const OVERPASS_ENDPOINT = 'https://overpass-api.de/api/interpreter'

export async function fetchOpenMapFacilities(signal?: AbortSignal): Promise<OpenMapFacility[]> {
  const query = '[out:json][timeout:45];area["ISO3166-1"="SL"]["admin_level"="2"]->.sierraLeone;(nwr["amenity"~"^(hospital|clinic)$"](area.sierraLeone);nwr["healthcare"~"^(hospital|clinic)$"](area.sierraLeone););out center tags;'
  const response = await fetch(`${OVERPASS_ENDPOINT}?data=${encodeURIComponent(query)}`, { signal })
  if (!response.ok) throw new Error('The public map service is temporarily unavailable.')

  const data = await response.json() as { elements?: OpenStreetMapElement[] }
  return (data.elements ?? []).flatMap((element) => {
    const tags = element.tags ?? {}
    const facilityType = tags.amenity === 'hospital' || tags.healthcare === 'hospital' ? 'hospital'
      : tags.amenity === 'clinic' || tags.healthcare === 'clinic' ? 'clinic' : null
    const latitude = element.lat ?? element.center?.lat
    const longitude = element.lon ?? element.center?.lon
    if (!facilityType || latitude == null || longitude == null) return []

    const address = [tags['addr:full'], tags['addr:street'], tags['addr:city']].filter(Boolean).join(', ')
    const location = tags['addr:suburb'] ?? tags['addr:district'] ?? tags['addr:city'] ?? tags['is_in'] ?? ''
    return [{
      id: -element.id,
      name: tags.name ?? `Unnamed ${facilityType}`,
      facility_type: facilityType,
      address,
      location,
      latitude,
      longitude,
      phone: tags.phone ?? tags['contact:phone'] ?? '',
      emergency_available: tags.emergency === 'yes',
      source: 'openstreetmap' as const,
    }]
  })
}
