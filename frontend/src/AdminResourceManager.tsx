import { FormEvent, KeyboardEvent, useEffect, useState } from 'react'
import { ArrowRight, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { api, AdminAppointment, AdminArticle, AdminDoctor, AdminFacility, AdminUser } from './api'

type Section = 'users'|'doctors'|'facilities'|'articles'|'appointments'

type AdminRecord = AdminUser|AdminDoctor|AdminFacility|AdminArticle|AdminAppointment
const paths:Record<Section,string>={users:'/admin/users/',doctors:'/admin/doctors/',facilities:'/admin/facilities/',articles:'/admin/articles/',appointments:'/admin/appointments/'}

export default function AdminResourceManager(){
  const [section,setSection]=useState<Section>('facilities')
  const [records,setRecords]=useState<AdminRecord[]>([])

  const [users,setUsers]=useState<AdminUser[]>([])
  const [facilities,setFacilities]=useState<AdminFacility[]>([])
  const [search,setSearch]=useState('')
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const [passwordTarget,setPasswordTarget]=useState<AdminUser|null>(null)
  const [newPassword,setNewPassword]=useState('')
  const [confirmPassword,setConfirmPassword]=useState('')
  async function load(){
    setError('')
    try{
      const result=await api<AdminRecord[]>(`${paths[section]}${search?`?search=${encodeURIComponent(search)}`:''}`)
      setRecords(result)
      if(section==='doctors'){
        const [allUsers,allFacilities]=await Promise.all([api<AdminUser[]>('/admin/users/?role=doctor'),api<AdminFacility[]>('/admin/facilities/')])
        setUsers(allUsers);setFacilities(allFacilities)
      }
    }catch(e){setError(e instanceof Error?e.message:'Unable to load administrator records.')}
  }
  useEffect(()=>{void load()},[section,search])
  async function mutate(path:string,method:'POST'|'PATCH'|'DELETE',body?:unknown):Promise<boolean>{
    setError('');setNotice('');setBusy(true)
    try{await api(path,{method,body:body?JSON.stringify(body):undefined});setNotice('Changes saved.');await load();return true}
    catch(e){setError(e instanceof Error?e.message:'Unable to save changes.');return false}
    finally{setBusy(false)}
  }
  async function create(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const formElement=e.currentTarget;const data=new FormData(formElement);let payload:Record<string,unknown>={}
    if(section==='users')payload={username:data.get('username'),password:data.get('password'),email:data.get('email'),first_name:data.get('first_name'),last_name:data.get('last_name'),role:data.get('role')}
    if(section==='doctors')payload={user:Number(data.get('user')),specialization:data.get('specialization'),qualifications:data.get('qualifications'),years_experience:Number(data.get('years_experience')||0),facility:data.get('facility')?Number(data.get('facility')):null,availability:data.get('availability'),photo_url:data.get('photo_url'),verified:false,active:true}
    if(section==='facilities'){
      const latitudeText=String(data.get('latitude')||'').trim(),longitudeText=String(data.get('longitude')||'').trim()
      if(Boolean(latitudeText)!==Boolean(longitudeText)){setError('Enter both map coordinates, or leave both blank.');return}
      const latitude=latitudeText?Number(latitudeText):null,longitude=longitudeText?Number(longitudeText):null
      if((latitude!==null&&(!Number.isFinite(latitude)||latitude < -90||latitude>90))||(longitude!==null&&(!Number.isFinite(longitude)||longitude < -180||longitude>180))){setError('Enter valid latitude and longitude values.');return}
      payload={name:data.get('name'),facility_type:data.get('facility_type'),location:data.get('location'),address:data.get('address'),latitude,longitude,phone:data.get('phone'),services:String(data.get('services')||'').split(',').map(x=>x.trim()).filter(Boolean),opening_hours:data.get('opening_hours'),emergency_available:data.get('emergency_available')==='on',verified:false,active:true}
    }
    if(section==='articles')payload={title:data.get('title'),category:data.get('category'),content:data.get('content'),source:data.get('source'),when_to_seek_care:data.get('when_to_seek_care'),published:false}
    if(await mutate(paths[section],'POST',payload))formElement.reset()
  }
  function toggle(item:AdminRecord,key:'is_active'|'active'|'verified'|'published'){
    const path=`${paths[section]}${item.id}/`
    void mutate(path,'PATCH',{[key]:!item[key as keyof AdminRecord]})
  }
  async function saveFacilityCoordinates(event:FormEvent<HTMLFormElement>,facility:AdminFacility){
    event.preventDefault();const data=new FormData(event.currentTarget)
    const latitudeText=String(data.get('latitude')||'').trim(),longitudeText=String(data.get('longitude')||'').trim()
    if(Boolean(latitudeText)!==Boolean(longitudeText)){setError('Enter both map coordinates, or leave both blank.');return}
    const latitude=latitudeText?Number(latitudeText):null,longitude=longitudeText?Number(longitudeText):null
    if((latitude!==null&&(!Number.isFinite(latitude)||latitude < -90||latitude>90))||(longitude!==null&&(!Number.isFinite(longitude)||longitude < -180||longitude>180))){setError('Enter valid latitude and longitude values.');return}
    await mutate(`${paths.facilities}${facility.id}/`,'PATCH',{latitude,longitude})
  }
  function deleteUser(user:AdminUser){
    const name=user.first_name||user.username
    if(!window.confirm(`Permanently delete the account for ${name} (@${user.username})? This cannot be undone and may remove linked account data.`))return
    void mutate(`${paths.users}${user.id}/`,'DELETE')
  }
  async function resetPassword(event:FormEvent<HTMLFormElement>,user:AdminUser){
    event.preventDefault()
    if(newPassword!==confirmPassword){setError('The passwords do not match.');return}
    if(await mutate(`${paths.users}${user.id}/`,'PATCH',{password:newPassword})){
      setPasswordTarget(null);setNewPassword('');setConfirmPassword('');setNotice(`Password updated for @${user.username}.`)
    }
  }
  const tabNames:Record<Section,string>={users:'Users',doctors:'Doctor verification',facilities:'Facilities',articles:'Health articles',appointments:'Appointments'}
  function handleTabKeyDown(event:KeyboardEvent<HTMLButtonElement>,tab:Section){
    const tabs=Object.keys(tabNames) as Section[]
    const current=tabs.indexOf(tab)
    const next=event.key==='ArrowRight'?(current+1)%tabs.length:event.key==='ArrowLeft'?(current+tabs.length-1)%tabs.length:event.key==='Home'?0:event.key==='End'?tabs.length-1:-1
    if(next<0)return
    event.preventDefault()
    const selected=tabs[next]
    setSection(selected);setSearch('');setNotice('')
    document.getElementById(`admin-tab-${selected}`)?.focus()
  }
  return <section className="admin-manager" id="doctor-verification"><div className="admin-manager-heading"><div><span className="eyebrow">RECORD MANAGEMENT</span><h2>Manage SmartCare data</h2></div><a href={new URL('/admin/',import.meta.env.VITE_API_BASE_URL||'http://localhost:8000/api').toString()} target="_blank" rel="noreferrer" className="text-link">Advanced admin <ArrowRight size={14}/></a></div><div className="admin-tabs" role="tablist" aria-label="Administrator data sections">{(Object.keys(tabNames) as Section[]).map(tab=><button type="button" id={`admin-tab-${tab}`} role="tab" aria-controls="admin-panel" aria-selected={section===tab} tabIndex={section===tab?0:-1} className={section===tab?'admin-tab active':'admin-tab'} onKeyDown={event=>handleTabKeyDown(event,tab)} onClick={()=>{setSection(tab);setSearch('');setNotice('')}} key={tab}>{tabNames[tab]}</button>)}</div><div id="admin-panel" role="tabpanel" aria-labelledby={`admin-tab-${section}`} tabIndex={0}>{error&&<div className="alert error" role="alert">{error}</div>}{notice&&<div className="alert success" role="status">{notice}</div>}{section!=='appointments'&&<label className="admin-search">Search records<input value={search} onChange={e=>setSearch(e.target.value)} placeholder={`Search ${tabNames[section].toLowerCase()}…`}/></label>}
    {section==='users'&&<><form className="admin-create-form" onSubmit={create}><b><Plus size={15}/> Add account</b><input name="username" placeholder="Username" required/><input name="password" type="password" minLength={8} placeholder="Temporary password" required/><input name="email" type="email" placeholder="Email"/><input name="first_name" placeholder="First name"/><input name="last_name" placeholder="Last name"/><select name="role" defaultValue="patient"><option value="patient">Patient</option><option value="doctor">Doctor</option></select><button className="button button-small" disabled={busy}>Create account</button></form>{passwordTarget&&<form className="admin-create-form password-reset-form" onSubmit={event=>void resetPassword(event,passwordTarget)}><b>Reset password for @{passwordTarget.username}</b><input aria-label="New password" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={event=>setNewPassword(event.target.value)} placeholder="New password (minimum 8 characters)" required/><input aria-label="Confirm new password" type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={event=>setConfirmPassword(event.target.value)} placeholder="Confirm new password" required/><button className="button button-small" disabled={busy}>Save new password</button><button type="button" className="text-button" onClick={()=>{setPasswordTarget(null);setNewPassword('');setConfirmPassword('')}}>Cancel</button></form>}<div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Account</th><th>Email</th><th>Role</th><th>Status</th><th>Action</th></tr></thead><tbody>{(records as AdminUser[]).map(u=><tr key={u.id}><td>{u.first_name||u.username} <small>@{u.username}</small></td><td>{u.email||'—'}</td><td><select aria-label={`Role for ${u.username}`} value={u.role} onChange={e=>void mutate(`${paths.users}${u.id}/`,'PATCH',{role:e.target.value})}><option value="patient">Patient</option><option value="doctor">Doctor</option><option value="admin">Admin</option></select></td><td>{u.is_active?'Active':'Disabled'}</td><td><button className="text-button" onClick={()=>toggle(u,'is_active')}>{u.is_active?'Disable':'Enable'}</button><button className="text-button" aria-label={`Reset password for ${u.username}`} onClick={()=>{setPasswordTarget(u);setNewPassword('');setConfirmPassword('');setError('');setNotice('')}}>Reset password</button><button className="icon-danger" aria-label={`Delete account ${u.username}`} onClick={()=>deleteUser(u)}><Trash2 size={14}/></button></td></tr>)}</tbody></table></div></>}
    {section==='doctors'&&<><form className="admin-create-form" onSubmit={create}><b><ShieldCheck size={15}/> Doctor profile setup and verification</b><p className="admin-note">Choose a doctor account that still needs a profile. New profiles remain hidden from the public directory until an administrator verifies them.</p><select name="user" required defaultValue=""><option value="">Select doctor account</option>{users.filter(u=>!(records as AdminDoctor[]).some(d=>d.user===u.id)).map(u=><option value={u.id} key={u.id}>{u.first_name} {u.last_name} (@{u.username})</option>)}</select><input name="specialization" placeholder="Specialization" required/><input name="qualifications" placeholder="Qualifications"/><input name="years_experience" type="number" min="0" placeholder="Years of experience"/><select name="facility" defaultValue=""><option value="">No facility assigned</option>{facilities.map(f=><option value={f.id} key={f.id}>{f.name}</option>)}</select><input name="availability" placeholder="Availability description"/><input name="photo_url" type="url" placeholder="Photo URL (optional)"/><button className="button button-small" disabled={busy}>Create profile for review</button></form><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Doctor</th><th>Specialty</th><th>Location</th><th>Verification status</th><th>Actions</th></tr></thead><tbody>{(records as AdminDoctor[]).map(d=><tr key={d.id}><td>{d.name}<small>{d.email}</small></td><td>{d.specialization}</td><td>{d.location||'—'}</td><td>{d.verified?'Verified':'Unverified'}</td><td><button className="text-button" onClick={()=>toggle(d,'verified')}>{d.verified?'Revoke verification':'Verify doctor'}</button><button className="text-button" onClick={()=>toggle(d,'active')}>{d.active?'Deactivate':'Activate'}</button><button className="icon-danger" aria-label={`Remove ${d.name}`} onClick={()=>void mutate(`${paths.doctors}${d.id}/`,'DELETE')}><Trash2 size={14}/></button></td></tr>)}</tbody></table></div></>}
    {section==='facilities'&&<><div className="alert">Facilities awaiting approval remain hidden from patient search until verified. Verify only after checking the facility details and map pin.</div><form className="admin-create-form" onSubmit={create}><b><Plus size={15}/> Add facility</b><input name="name" placeholder="Facility name" required/><select name="facility_type"><option value="hospital">Hospital</option><option value="clinic">Clinic</option><option value="health_centre">Health centre</option><option value="other">Other</option></select><input name="location" placeholder="District / location"/><input name="address" placeholder="Address"/><input name="latitude" inputMode="text" placeholder="Latitude (optional)"/><input name="longitude" inputMode="text" placeholder="Longitude (optional)"/><input name="phone" placeholder="Phone"/><input name="services" placeholder="Services, comma separated"/><input name="opening_hours" placeholder="Opening hours"/><label className="check-label"><input name="emergency_available" type="checkbox"/> Emergency availability</label><button className="button button-small" disabled={busy}>Add facility</button></form><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Facility</th><th>Location</th><th>Type</th><th>Map coordinates</th><th>Approval</th><th>Actions</th></tr></thead><tbody>{(records as AdminFacility[]).map(f=><tr key={f.id}><td>{f.name}<small>{f.phone||f.address}</small></td><td>{f.location||'—'}</td><td>{f.facility_type}</td><td><form className="coordinate-editor" onSubmit={event=>void saveFacilityCoordinates(event,f)}><input name="latitude" inputMode="text" aria-label={`${f.name} latitude`} defaultValue={f.latitude??''} placeholder="Latitude"/><input name="longitude" inputMode="text" aria-label={`${f.name} longitude`} defaultValue={f.longitude??''} placeholder="Longitude"/><button className="text-button" disabled={busy}>Save pin</button></form></td><td>{f.verified?'Approved':'Needs approval'}</td><td><button className="text-button" onClick={()=>toggle(f,'verified')}>{f.verified?'Revoke approval':'Approve listing'}</button><button className="text-button" onClick={()=>toggle(f,'active')}>{f.active?'Deactivate':'Activate'}</button><button className="icon-danger" aria-label={`Remove ${f.name}`} onClick={()=>void mutate(`${paths.facilities}${f.id}/`,'DELETE')}><Trash2 size={14}/></button></td></tr>)}</tbody></table></div></>}
    {section==='articles'&&<><form className="admin-create-form admin-article-form" onSubmit={create}><b><Plus size={15}/> Add sourced health article</b><input name="title" placeholder="Title" required/><select name="category"><option value="malaria">Malaria</option><option value="hypertension">Hypertension</option><option value="diabetes">Diabetes</option><option value="maternal">Maternal health</option><option value="child">Child health</option><option value="nutrition">Nutrition</option><option value="infectious">Infectious diseases</option><option value="prevention">Preventive healthcare</option><option value="other">Other</option></select><textarea name="content" placeholder="Article content" required/><input name="source" placeholder="Source citation" required/><textarea name="when_to_seek_care" placeholder="When to seek medical care"/><button className="button button-small" disabled={busy}>Save draft</button></form><div className="admin-record-list">{(records as AdminArticle[]).map(a=><article className="admin-record" key={a.id}><div><b>{a.title}</b><small>{a.category} · {a.published?'Published':'Draft'} · Source: {a.source}</small></div><button className="text-button" onClick={()=>toggle(a,'published')}>{a.published?'Unpublish':'Publish'}</button><button className="icon-danger" aria-label={`Delete ${a.title}`} onClick={()=>void mutate(`${paths.articles}${a.id}/`,'DELETE')}><Trash2 size={14}/></button></article>)}</div></>}
    {section==='appointments'&&<div className="admin-record-list">{(records as AdminAppointment[]).map(a=><article className="admin-record" key={a.id}><div><b>{a.patient_name} → {a.doctor_name}</b><small>{a.appointment_date} · {a.start_time.slice(0,5)}</small></div><select aria-label={`Status for appointment ${a.id}`} value={a.status} onChange={e=>void mutate(`${paths.appointments}${a.id}/`, 'PATCH',{status:e.target.value})}><option value="pending">Pending</option><option value="confirmed">Confirmed</option><option value="rejected">Rejected</option><option value="cancelled">Cancelled</option><option value="completed">Completed</option></select></article>)}</div>}
    {!records.length&&<div className="empty-state admin-empty"><span className="empty-icon"><ShieldCheck/></span><b>No {tabNames[section].toLowerCase()} found</b><p>Records will appear here when they are created or match your search.</p></div>}
    </div>
  </section>
}
