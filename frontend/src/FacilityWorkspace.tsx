import { FormEvent, useEffect, useState } from 'react'
import { ArrowRight, MapPin } from 'lucide-react'
import { api, Facility } from './api'

type FacilityAccount = Facility & { verified: boolean; active: boolean; emergency_available: boolean }

export default function FacilityWorkspace() {
  const [profile, setProfile] = useState<FacilityAccount | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    void api<FacilityAccount>('/facilities/me/').then((result) => {
      if (active) setProfile(result)
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Unable to load facility details.')
    })
    return () => { active = false }
  }, [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!profile) return
    setError('')
    setNotice('')
    setBusy(true)
    const data = new FormData(event.currentTarget)
    const latitudeText = String(data.get('latitude') || '').trim()
    const longitudeText = String(data.get('longitude') || '').trim()
    if (Boolean(latitudeText) !== Boolean(longitudeText)) {
      setError('Enter both map coordinates, or leave both blank.')
      setBusy(false)
      return
    }
    const latitude = latitudeText ? Number(latitudeText) : null
    const longitude = longitudeText ? Number(longitudeText) : null
    if ((latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) || (longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180))) {
      setError('Enter valid coordinates. Latitude is -90 to 90; longitude is -180 to 180.')
      setBusy(false)
      return
    }

    try {
      const updated = await api<FacilityAccount>('/facilities/me/', {
        method: 'PATCH',
        body: JSON.stringify({
          name: data.get('name'),
          facility_type: data.get('facility_type'),
          address: data.get('address'),
          location: data.get('location'),
          latitude,
          longitude,
          phone: data.get('phone'),
          opening_hours: data.get('opening_hours'),
          services: String(data.get('services') || '').split(',').map((item) => item.trim()).filter(Boolean),
          emergency_available: data.get('emergency_available') === 'on',
        }),
      })
      setProfile(updated)
      setNotice(updated.verified ? 'Facility details saved.' : 'Details saved. An administrator must approve the listing before patient search can show it.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save facility details.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="dashboard-page">
    <div className="dashboard-heading"><div><span className="eyebrow">FACILITY ACCOUNT</span><h1>Facility workspace</h1><p>Maintain accurate details so patients can find your hospital or clinic.</p></div></div>
    {error && <div role="alert" className="alert error">{error}</div>}
    {notice && <div role="status" aria-live="polite" className="alert success">{notice}</div>}
    {profile ? <>
      <div className="alert">{profile.verified ? 'Verified listing. Changes to your name, address, facility type, or coordinates require administrator review and temporarily remove your listing from patient search.' : 'Your facility is awaiting administrator approval and is not listed publicly yet.'}</div>
      <form onSubmit={save} aria-busy={busy} className="history-panel form-stack">
        <label>Facility name<input name="name" defaultValue={profile.name} required /></label>
        <label>Facility type<select name="facility_type" defaultValue={profile.facility_type}><option value="hospital">Hospital</option><option value="clinic">Clinic</option><option value="health_centre">Health centre</option><option value="other">Other</option></select></label>
        <label>Address<input name="address" defaultValue={profile.address} required /></label>
        <label>District / location<input name="location" defaultValue={profile.location} required /></label>
        <label>Phone<input name="phone" defaultValue={profile.phone} /></label>
        <label>Services (comma-separated)<input name="services" defaultValue={profile.services.join(', ')} /></label>
        <label>Opening hours<input name="opening_hours" defaultValue={profile.opening_hours} /></label>
        <label>Latitude<input name="latitude" inputMode="text" defaultValue={profile.latitude ?? ''} placeholder="e.g. 8.4840" /></label>
        <label>Longitude<input name="longitude" inputMode="text" defaultValue={profile.longitude ?? ''} placeholder="e.g. -13.2299" /></label>
        <label className="check-label"><input name="emergency_available" type="checkbox" defaultChecked={profile.emergency_available} /> Emergency availability</label>
        <div className="alert"><MapPin size={16} /> Coordinates should point to the facility entrance. An administrator must approve the listing before it appears in patient search.</div>
        {busy && <div role="status" aria-live="polite" className="alert">Saving facility profile…</div>}
        <button className="button" disabled={busy}>{busy ? 'Saving…' : 'Save facility profile'} <ArrowRight size={16} /></button>
      </form>
    </> : !error ? <p className="loading-state">Loading facility details…</p> : null}
  </section>
}
