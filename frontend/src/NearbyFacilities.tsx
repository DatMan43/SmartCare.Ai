import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, CheckCircle2, Hospital, MapPin, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api, Facility, User } from './api'

type Coords={latitude:number;longitude:number}
function distanceKm(from:Coords,to:Coords){const rad=(value:number)=>value*Math.PI/180;const dLat=rad(to.latitude-from.latitude);const dLon=rad(to.longitude-from.longitude);const a=Math.sin(dLat/2)**2+Math.cos(rad(from.latitude))*Math.cos(rad(to.latitude))*Math.sin(dLon/2)**2;return 6371*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a))}

export default function NearbyFacilities({user}:{user:User|null}){
  const [facilities,setFacilities]=useState<Facility[]>([])
  const [query,setQuery]=useState('')
  const [facilityType,setFacilityType]=useState('')
  const [coords,setCoords]=useState<Coords|null>(null)
  const [locating,setLocating]=useState(false)
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  useEffect(()=>{void api<Facility[]>('/facilities/').then(setFacilities).catch(reason=>setError(reason.message)).finally(()=>setLoading(false))},[])
  const results=useMemo(()=>facilities.filter(f=>(!facilityType||f.facility_type===facilityType)&&`${f.name} ${f.facility_type} ${f.address} ${f.location}`.toLowerCase().includes(query.toLowerCase())).map(f=>{const latitude=f.latitude===null?NaN:Number(f.latitude);const longitude=f.longitude===null?NaN:Number(f.longitude);return{facility:f,latitude,longitude,distance:coords&&Number.isFinite(latitude)&&Number.isFinite(longitude)?distanceKm(coords,{latitude,longitude}):null}}).sort((a,b)=>a.distance===null?b.distance===null?0:1:b.distance===null?-1:a.distance-b.distance),[facilities,query,facilityType,coords])
  function findNearby(){
    setError('')
    if(!navigator.geolocation){setError('Location is not available in this browser. You can still browse by location.');return}
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      position=>{setCoords({latitude:position.coords.latitude,longitude:position.coords.longitude});setLocating(false)},
      ()=>{setError('Location permission was not granted. You can still browse the directory.');setLocating(false)},
      {enableHighAccuracy:false,timeout:12000,maximumAge:60000},
    )
  }
  return <section className="content-page directory-page"><div className="page-intro"><span className="eyebrow">HEALTHCARE DIRECTORY</span><h1>Find a facility<br/><em>near your community.</em></h1><p>Only administrator-verified facilities appear here. Use your location to sort listings with verified coordinates by distance.</p></div>
    <div className="directory-filters"><div className="search-bar"><Search size={20}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search facility name, address, or area" aria-label="Search facilities"/></div><select className="filter-input" value={facilityType} onChange={event=>setFacilityType(event.target.value)} aria-label="Filter facility type"><option value="">All facility types</option><option value="hospital">Hospital</option><option value="clinic">Clinic</option><option value="health_centre">Health centre</option><option value="other">Other</option></select><button type="button" className="button button-small" onClick={findNearby} disabled={locating} aria-busy={locating}><MapPin size={15}/>{locating?'Finding your location…':coords?'Refresh my location':'Find near me'}</button></div>
    {locating&&<p role="status" aria-live="polite" className="loading-state">Finding your location…</p>}
    {error&&<div role="alert" className="alert error">{error}</div>}{coords&&<div role="status" aria-live="polite" className="alert">Results with coordinates are ordered by straight-line distance. Directions open in Google Maps and use its live routing.</div>}
    {user?.role==='facility'&&<Link className="text-link" to="/dashboard">Manage your facility profile <ArrowRight size={15}/></Link>}
    <div className="public-map-panel" role="region" aria-label="Public map of Sierra Leone healthcare facilities"><div className="alert">Public OpenStreetMap view of Sierra Leone. Verified facility pins appear on the facility cards when coordinates are available.</div><iframe title="Public map of Sierra Leone healthcare facilities" height="280" loading="lazy" referrerPolicy="no-referrer-when-downgrade" src="https://www.openstreetmap.org/export/embed.html?bbox=-13.4%2C6.8%2C-10.2%2C10.1&amp;layer=mapnik" style={{width:'100%',border:0,borderRadius:14}} /></div>
    {loading?<p className="loading-state" role="status" aria-live="polite">Loading verified facilities…</p>:results.length===0?<div className="empty-state directory-empty" role="status" aria-live="polite"><span className="empty-icon"><Hospital/></span><b>No verified facilities found</b><p>Try another search or check back after a listing is reviewed. No locations are guessed.</p></div>:<><p className="sr-only" role="status" aria-live="polite">{results.length} verified {results.length===1?'facility':'facilities'} found.</p><div className="directory-grid">{results.map(({facility,distance,latitude,longitude})=><article className="directory-card" key={facility.id}><div className="directory-card-head"><span className="doctor-avatar facility-avatar"><Hospital/></span><span className="verified-badge"><CheckCircle2 size={14}/> Verified</span></div><h3>{facility.name}</h3><p className="specialty">{facility.facility_type.replace('_',' ')}{distance!==null&&` · ${distance<1?`${Math.round(distance*1000)} m`:`${distance.toFixed(1)} km`} away`}</p><div className="directory-details">{facility.address&&<span>{facility.address}</span>}{facility.location&&<span>{facility.location}</span>}{facility.phone&&<a href={`tel:${facility.phone}`}>{facility.phone}</a>}{facility.opening_hours&&<span>Hours: {facility.opening_hours}</span>}{facility.emergency_available&&<span className="emergency-tag">Emergency availability listed</span>}{facility.services.length>0&&<span>Services: {facility.services.join(', ')}</span>}</div>{Number.isFinite(latitude)&&Number.isFinite(longitude)&&<><iframe title={`Map showing ${facility.name}`} height="220" loading="lazy" referrerPolicy="no-referrer-when-downgrade" src={`https://www.openstreetmap.org/export/embed.html?bbox=${longitude-0.01}%2C${latitude-0.01}%2C${longitude+0.01}%2C${latitude+0.01}&layer=mapnik&marker=${latitude}%2C${longitude}`} style={{width:'100%',border:0,borderRadius:14}}/><a className="button button-small" href={`https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`} target="_blank" rel="noreferrer">Directions in Maps <ArrowRight size={14}/></a></>}</article>)}</div></>}
  </section>
}
