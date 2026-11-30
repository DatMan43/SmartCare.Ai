import { FormEvent, useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import { Activity, ArrowRight, BookOpen, CalendarDays, CheckCircle2, Clock, ClipboardPlus, HeartPulse, Hospital, LogOut, Menu, MessageCircle, Search, ShieldCheck, Stethoscope, UserRound, X } from 'lucide-react'
import { api, AdminStats, API_BASE_URL, Article, Assessment, Appointment, AppointmentSlot, ChatMessage, ChatSession, clearBrowserSession, Doctor, Facility, restoreBrowserSession, User } from './api'
import AdminResourceManager from './AdminResourceManager'
import DoctorMessages from './DoctorMessages'
import LandingPage from './LandingPage'
import FacilityWorkspace from './FacilityWorkspace'
import NearbyFacilities from './NearbyFacilities'
import PasswordInput from './PasswordInput'

function App() {
  const [user,setUser]=useState<User|null>(null); const [mobileOpen,setMobileOpen]=useState(false); const [authLoading,setAuthLoading]=useState(true)
  const navigate=useNavigate()
  useEffect(()=>{
    let active=true
    void restoreBrowserSession().then(restored=>{if(active)setUser(restored)}).catch(()=>{if(active)setUser(null)}).finally(()=>{if(active)setAuthLoading(false)})
    return ()=>{active=false}
  },[])
  async function logout(){
    try {
      if(user) await api('/auth/browser/logout/',{method:'POST'})
      clearBrowserSession(); setUser(null); navigate('/')
    } catch {
      window.alert('Unable to sign out while offline. Check your connection and try again.')
    }
  }
  if(authLoading)return <main className="loading-state" aria-live="polite">Starting a secure SmartCare session…</main>
  const nav=user?.role==='patient'
    ? [['/dashboard','Dashboard'],['/doctors','Find care'],['/appointments','Visits'],['/messages','Messages']]
    : user?.role==='doctor'
      ? [['/dashboard','Doctor workspace'],['/appointments','Schedule'],['/messages','Messages']]
      : user?.role==='admin'
        ? [['/dashboard','Admin dashboard'],['/doctors','Doctors'],['/facilities','Facilities']]
        : user?.role==='facility'
          ? [['/dashboard','Workspace']]
        : [['/','Home'],['/doctors','Doctors'],['/facilities','Facilities'],['/health','Health information']]
  const moreNav=user?.role==='patient'
    ? [['/assessment','Assess symptoms'],['/chat','Health assistant'],['/facilities','Facilities'],['/health','Health information'],['/profile','Profile']]
    : user?.role==='doctor'
      ? [['/profile','Professional profile']]
      : user?.role==='admin'
        ? [['/health','Health information'],['/profile','Profile']]
        : user?.role==='facility'
          ? [['/profile','Profile']]
          : []
  const mobileNav = user?.role === 'patient'
    ? [['/dashboard', 'Home', Activity], ['/assessment', 'Assess', ClipboardPlus], ['/appointments', 'Visits', CalendarDays], ['/messages', 'Messages', MessageCircle], ['/profile', 'Profile', UserRound]] as const
    : user?.role === 'doctor'
      ? [['/dashboard', 'Home', Activity], ['/appointments', 'Schedule', CalendarDays], ['/messages', 'Messages', MessageCircle], ['/profile', 'Profile', UserRound]] as const
      : user?.role === 'admin'
        ? [['/dashboard', 'Home', Activity], ['/doctors', 'Doctors', Stethoscope], ['/facilities', 'Facilities', Hospital], ['/health', 'Health', BookOpen], ['/profile', 'Profile', UserRound]] as const
        : user?.role === 'facility'
          ? [['/dashboard', 'Workspace', Activity], ['/profile', 'Profile', UserRound]] as const
        : [['/', 'Home', Activity], ['/doctors', 'Doctors', Stethoscope], ['/facilities', 'Places', Hospital], ['/health', 'Health', BookOpen], ['/login', 'Sign in', UserRound]] as const
  return <div className="app-shell">
    <a className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:p-3 focus:text-slate-900 focus:shadow-lg" href="#main-content">Skip to content</a>
    <header className="topbar">
      <Link to={user ? '/dashboard' : '/'} className="brand"><span className="brand-mark"><HeartPulse size={21}/></span><span>SmartCare <b>AI</b></span></Link>
      <button className="mobile-toggle" aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'} aria-controls="main-navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(!mobileOpen)}>{mobileOpen ? <X aria-hidden="true"/> : <Menu aria-hidden="true"/>}</button>
      <nav id="main-navigation" className={mobileOpen ? 'nav-links open' : 'nav-links'} aria-label="Main navigation">
        {nav.map(([to, label]) => <NavLink key={to} to={to} end={to === '/'} onClick={() => setMobileOpen(false)}>{label}</NavLink>)}
        {user && moreNav.length > 0 && <details className="nav-more"><summary>More</summary><div className="nav-more-menu">{moreNav.map(([to,label])=><NavLink key={to} to={to} onClick={()=>setMobileOpen(false)}>{label}</NavLink>)}</div></details>}
        {user ? <button className="nav-logout" onClick={logout}><LogOut size={16}/><span>Sign out</span></button> : <><Link className="nav-login" to="/login">Log in</Link><Link className="button button-small" to="/register">Get started <ArrowRight size={15}/></Link></>}
      </nav>
    </header>
    <main id="main-content" tabIndex={-1}><Routes>
      <Route path="/" element={<LandingPage user={user}/>}/>
      <Route path="/login" element={<Auth mode="login" onAuth={u => { setUser(u); navigate('/dashboard') }}/>}/>
      <Route path="/register" element={<Auth mode="register" onAuth={u => { setUser(u); navigate('/dashboard') }}/>}/>
      <Route path="/dashboard" element={user?.role==='facility'?<FacilityWorkspace/>:<Dashboard user={user}/>}/>
      <Route path="/appointments" element={<AppointmentsPage user={user}/>}/>
      <Route path="/messages" element={<Protected user={user} roles={['patient','doctor']}><DoctorMessages user={user!}/></Protected>}/>
      <Route path="/chat" element={<Protected user={user} roles={['patient']}><Chat user={user}/></Protected>}/>
      <Route path="/assessment" element={<Protected user={user} roles={['patient']}><AssessmentPage user={user}/></Protected>}/>
      <Route path="/doctors" element={<Directory kind="doctors" user={user}/>}/>
      <Route path="/facilities" element={<NearbyFacilities user={user}/>}/>
      <Route path="/health" element={<Health/>}/>
      <Route path="/profile" element={<Profile user={user} onUpdate={setUser}/>}/>
      <Route path="*" element={<LandingPage user={user}/>}/>
    </Routes></main>
    <nav className="mobile-tabbar" aria-label="App navigation">
      {mobileNav.map(([to, label, Icon]) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => isActive ? 'mobile-tab active' : 'mobile-tab'}><Icon size={20} strokeWidth={1.9}/><span>{label}</span></NavLink>)}
    </nav>
    <Footer/>
  </div>
}


function RegistrationForm({onAuth}:{onAuth:(u:User)=>void}) {
  const [role,setRole]=useState<'patient'|'doctor'|'facility'>('patient')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [pending,setPending]=useState<{username:string;email:string}|null>(null)
  const [codeDelivery,setCodeDelivery]=useState<'terminal'|'resend'|'email'>('email')
  const [code,setCode]=useState('')
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setError('');setBusy(true)
    const values=Object.fromEntries(new FormData(event.currentTarget).entries())
    if(values.password!==values.confirm_password){setError('Passwords do not match.');setBusy(false);return}
    values.role=role
    try{
      const result=await api<{verification_required:boolean;email:string;code_delivery?:'terminal'|'resend'|'email'} & Partial<{token:string;user:User}>>('/auth/register/',{method:'POST',body:JSON.stringify(values)})
      if(result.verification_required){setPending({username:String(values.username),email:result.email});setCodeDelivery(result.code_delivery||'email');return}
      if(result.user){onAuth(result.user)}
    }catch(reason){setError(reason instanceof Error?reason.message:'Unable to create account.')}
    finally{setBusy(false)}
  }
  async function verify(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setError('');setBusy(true)
    try{const result=await api<{user:User}>('/auth/browser/verify-email/',{method:'POST',body:JSON.stringify({username:pending?.username,code})});onAuth(result.user)}
    catch(reason){setError(reason instanceof Error?reason.message:'Unable to verify email.')}
    finally{setBusy(false)}
  }
  return <section className="auth-wrap"><div className="auth-card"><span className="eyebrow">{pending?'VERIFY YOUR EMAIL':'CREATE YOUR ACCOUNT'}</span><h1>{pending?codeDelivery==='terminal'?'Check the backend terminal.':'Check your inbox.':'A little more support,'}<br/><em>{pending?'Enter your code.':'when you need it.'}</em></h1><p>{pending?codeDelivery==='terminal'?'The complete development email containing your latest code is printed in the backend terminal. Use the newest message; it expires in 10 minutes.':codeDelivery==='resend'?`Resend accepted a verification email request for ${pending.email}. Check your inbox and spam folder.`:`We sent an account verification code to ${pending.email}.` :role==='facility'?'Register a hospital or clinic account. The facility profile remains hidden until an administrator verifies it.':'Choose how you’ll use SmartCare. Doctor profiles require administrator verification before appearing in the directory.'}</p>
    {pending?<form className="form-stack" onSubmit={verify}><label>6-digit email code<input value={code} onChange={event=>setCode(event.target.value.replace(/\D/g,'').slice(0,6))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required/></label>{error&&<div className="alert error" role="alert">{error}</div>}<button className="button full" disabled={busy||code.length!==6}>{busy?'Please wait…':'Verify email'} <ArrowRight size={17}/></button></form>:<form className="form-stack" onSubmit={submit}>
      <label>Account type<select value={role} onChange={event=>setRole(event.target.value as typeof role)}><option value="patient">Patient</option><option value="doctor">Doctor</option><option value="facility">Hospital / clinic</option></select></label>
      {role==='facility'&&<><label>Facility name<input name="facility_name" autoComplete="organization" required/></label><label>Facility type<select name="facility_type"><option value="hospital">Hospital</option><option value="clinic">Clinic</option></select></label><label>Facility address<input name="facility_address" autoComplete="street-address" required/></label><label>District / location<input name="facility_location" placeholder="For example, Freetown" required/></label><label>Facility phone (optional)<input name="facility_phone" autoComplete="tel"/></label></>}
      {role==='doctor'&&<label>Medical specialization<input name="specialization" placeholder="For example: General practice" required/></label>}
      <label>First name<input name="first_name" autoComplete="given-name" required/></label><label>Last name<input name="last_name" autoComplete="family-name" required/></label><label>Email<input type="email" name="email" autoComplete="email" required/></label><label>Phone (optional)<input name="phone" autoComplete="tel"/></label><label>Username<input name="username" autoComplete="username" required/></label><PasswordInput label="Password" name="password" minLength={8} autoComplete="new-password" required/><PasswordInput label="Confirm password" name="confirm_password" minLength={8} autoComplete="new-password" required/>
      {error&&<div className="alert error" role="alert">{error}</div>}<button className="button full" disabled={busy}>{busy?'Please wait…':role==='facility'?'Register facility':'Create account'} <ArrowRight size={17}/></button>
    </form>}
    <p className="auth-switch">Already registered? <Link to="/login">Log in</Link></p></div></section>
}

function Auth({mode,onAuth}:{mode:'login'|'register';onAuth:(u:User)=>void}) {
  const navigate=useNavigate()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [role,setRole]=useState<'patient'|'doctor'|'facility'>('patient')
  const [needsOtp,setNeedsOtp]=useState(false)
  const [verificationUsername,setVerificationUsername]=useState('')
  const [verificationEmail,setVerificationEmail]=useState('')
  const [codeDelivery,setCodeDelivery]=useState<'terminal'|'resend'|'email'>('email')
  const [otpNotice,setOtpNotice]=useState('')
  const [otp,setOtp]=useState('')
  const [resetStep,setResetStep]=useState<0|1|2>(0)
  const [resetEmail,setResetEmail]=useState('')
  const [resetCode,setResetCode]=useState('')
  const [resetNotice,setResetNotice]=useState('')
  const isRegister=mode==='register'

  if(isRegister)return <RegistrationForm onAuth={onAuth}/>

  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setError('');setBusy(true)
    const form=new FormData(e.currentTarget)
    const data=Object.fromEntries(form.entries())
    if(isRegister&&data.password!==data.confirm_password){setError('Passwords do not match.');setBusy(false);return}
    if(isRegister)data.role=role
    try{
      const result=await api<{user?:User;verification_required?:boolean;email?:string;code_delivery?:'terminal'|'resend'|'email'}>(`/auth/browser/${mode}/`,{method:'POST',body:JSON.stringify(data)})
      if(isRegister&&result.verification_required){
        setVerificationUsername(String(data.username));setVerificationEmail(result.email||String(data.email));setCodeDelivery(result.code_delivery||'email');setOtpNotice('');setNeedsOtp(true);return
      }
      if(result.user){onAuth(result.user)}
    }catch(e){setError(e instanceof Error?e.message:'Unable to continue.')}
    finally{setBusy(false)}
  }

  async function verifyEmail(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setError('');setBusy(true)
    try{
      const result=await api<{user:User}>('/auth/browser/verify-email/',{method:'POST',body:JSON.stringify({username:verificationUsername,code:otp})})
      onAuth(result.user)
    }catch(e){setError(e instanceof Error?e.message:'Unable to verify your email.')}
    finally{setBusy(false)}
  }

  async function resendCode(){
    setError('');setBusy(true)
    try{
      const result=await api<{detail:string;code_delivery?:'terminal'|'resend'|'email'}>('/auth/resend-email-code/',{method:'POST',body:JSON.stringify({email:verificationEmail})})
      setOtpNotice(result.code_delivery==='terminal'?'A new code was printed in the backend terminal. Ask the person running the backend to share it.':result.code_delivery==='resend'?'Resend accepted a new verification email request. Check your inbox and spam folder.':'If your account is awaiting verification, a new code has been sent to your email.')
    }catch(e){setError(e instanceof Error?e.message:'Unable to resend the code.')}
    finally{setBusy(false)}
  }

  async function requestPasswordReset(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError('');setResetNotice('')
    try{
      const result=await api<{detail:string;code_delivery:'terminal'|'resend'|'email'}>('/auth/password-reset/request/',{method:'POST',body:JSON.stringify({email:resetEmail})})
      setResetNotice(result.code_delivery==='terminal'?'If this email belongs to an active account, the reset code was printed in the backend terminal. Ask the person running the backend for the latest code.':result.code_delivery==='resend'?'If this email belongs to an active account, Resend accepted a reset email request. Check your inbox and spam folder.':'If this email belongs to an active account, a reset code has been sent to the email address. It expires in 10 minutes.')
      setResetStep(2)
    }catch(e){setError(e instanceof Error?e.message:'Unable to request a reset code.')}
    finally{setBusy(false)}
  }

  async function confirmPasswordReset(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError('')
    const form=new FormData(event.currentTarget)
    const password=String(form.get('password')||'')
    const confirmPassword=String(form.get('confirm_password')||'')
    if(password!==confirmPassword){setError('Passwords do not match.');setBusy(false);return}
    try{
      const result=await api<{detail:string}>('/auth/password-reset/confirm/',{method:'POST',body:JSON.stringify({email:resetEmail,code:resetCode,password,confirm_password:confirmPassword})})
      setResetNotice(result.detail);setResetStep(0);setResetCode('')
    }catch(e){setError(e instanceof Error?e.message:'Unable to reset your password.')}
    finally{setBusy(false)}
  }

  return <section className="auth-wrap">
    <div className="auth-card">
      <button type="button" className="text-button auth-back" onClick={() => navigate('/')} aria-label="Back">← Back</button>
      <span className="eyebrow">{resetStep ? 'PASSWORD RESET' : needsOtp ? 'VERIFY YOUR EMAIL' : isRegister ? 'CREATE YOUR ACCOUNT' : 'WELCOME BACK'}</span>
      <h1>{resetStep === 1 ? 'Reset your password.' : resetStep === 2 ? 'Choose a new password.' : needsOtp ? codeDelivery === 'terminal' ? 'Check the backend terminal.' : 'Check your inbox.' : isRegister ? 'A little more support,' : 'Good to see you,'}<br /><em>{resetStep ? 'Secure your account.' : needsOtp ? 'Enter your code.' : 'when you need it.'}</em></h1>
      <p>{resetStep === 1 ? 'Enter the email address associated with your account. If it is registered, we will provide instructions to reset your password.' : resetStep === 2 ? resetNotice : needsOtp ? codeDelivery === 'terminal' ? 'The complete development email containing your latest code is printed in the backend terminal. Use the newest message; it expires in 10 minutes.' : codeDelivery === 'resend' ? `Resend accepted a 6-digit email request for ${verificationEmail}. It expires in 10 minutes.` : `We sent a 6-digit email code to ${verificationEmail}. It expires in 10 minutes.` : isRegister ? 'Choose how you’ll use SmartCare. Doctor profiles require administrator verification before appearing in the directory.' : 'Sign in to continue to your personal health companion.'}</p>
      {resetStep === 0 && resetNotice && <div className="alert success" role="status">{resetNotice}</div>}
      {resetStep === 1 && <form onSubmit={requestPasswordReset} className="form-stack">
        <label>Email<input type="email" autoComplete="email" value={resetEmail} onChange={event => setResetEmail(event.target.value)} required /></label>
        {error && <div className="alert error" role="alert">{error}</div>}
        <button className="button full" disabled={busy}>{busy ? 'Please wait…' : 'Send reset code'} <ArrowRight size={17} /></button>
        <button type="button" className="text-button" onClick={() => { setResetStep(0); setError('') }}>Back to log in</button>
      </form>}
      {resetStep === 2 && <form onSubmit={confirmPasswordReset} className="form-stack">
        <label>6-digit reset code<input aria-label="Reset code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={resetCode} onChange={event => setResetCode(event.target.value.replace(/\\D/g, '').slice(0, 6))} required /></label>
        <PasswordInput label="New password" name="password" minLength={8} autoComplete="new-password" required />
        <PasswordInput label="Confirm new password" name="confirm_password" minLength={8} autoComplete="new-password" required />
        {error && <div className="alert error" role="alert">{error}</div>}
        <button className="button full" disabled={busy || resetCode.length !== 6}>{busy ? 'Please wait…' : 'Reset password'} <ArrowRight size={17} /></button>
        <button type="button" className="text-button" disabled={busy} onClick={() => { setResetStep(1); setResetCode(''); setError('') }}>Request another code</button>
      </form>}
      {resetStep === 0 && needsOtp && <>
        {otpNotice && <div className="alert success" role="status">{otpNotice}</div>}
        <form onSubmit={verifyEmail} className="form-stack">
          <label>6-digit email code<input aria-label="Verification code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={event => setOtp(event.target.value.replace(/\\D/g, '').slice(0, 6))} required /></label>
          {error && <div className="alert error" role="alert">{error}</div>}
          <button className="button full" disabled={busy || otp.length !== 6}>{busy ? 'Please wait…' : 'Verify email'} <ArrowRight size={17} /></button>
        </form>
        <button type="button" className="text-button" disabled={busy} onClick={() => void resendCode()}>Resend verification code</button>
      </>}
      {resetStep === 0 && !needsOtp && <form onSubmit={submit} className="form-stack">
        {isRegister && <>
          <label>Account type<select aria-label="Account type" name="role" value={role} onChange={event => setRole(event.target.value as 'patient' | 'doctor')}><option value="patient">Patient</option><option value="doctor">Doctor</option></select></label>
          {role === 'doctor' && <label>Medical specialization<input name="specialization" autoComplete="organization-title" placeholder="For example: General practice" required /></label>}
          <label>First name<input name="first_name" autoComplete="given-name" required /></label>
          <label>Last name<input name="last_name" autoComplete="family-name" required /></label>
          <label>Email<input type="email" name="email" autoComplete="email" required /></label>
          <label>Phone (optional)<input name="phone" autoComplete="tel" /></label>
        </>}
        <label>Username<input name="username" autoComplete="username" required /></label>
        <PasswordInput label="Password" name="password" minLength={8} autoComplete={isRegister ? 'new-password' : 'current-password'} required />
        {isRegister && <PasswordInput label="Confirm password" name="confirm_password" minLength={8} autoComplete="new-password" required />}
        {error && <div className="alert error" role="alert">{error}</div>}
        <button className="button full" disabled={busy}>{busy ? 'Please wait…' : isRegister ? 'Create account' : 'Log in'} <ArrowRight size={17} /></button>
      </form>}
      {resetStep === 0 && !isRegister && !needsOtp && <button type="button" className="text-button" onClick={() => { setResetStep(1); setResetNotice(''); setError('') }}>Forgot password?</button>}
      {resetStep === 0 && <p className="auth-switch">{needsOtp ? 'Wrong email? ' : isRegister ? 'Already registered? ' : 'New to SmartCare? '}<Link to={needsOtp ? '/register' : isRegister ? '/login' : '/register'}>{needsOtp ? 'Start again' : isRegister ? 'Log in' : 'Create an account'}</Link></p>}
    </div>
  </section>
}

function Protected({user,children,roles}:{user:User|null;children?:React.ReactNode;roles?:User['role'][]}) { if(!user) return <section className="empty-auth"><div className="step-icon"><ShieldCheck/></div><h2>Sign in to continue</h2><p>Your health information is private to your account.</p><Link className="button" to="/login">Log in <ArrowRight size={16}/></Link></section>; if(roles&&!roles.includes(user.role)) return <section className="empty-auth"><div className="step-icon"><ShieldCheck/></div><h2>This page is not available for your account</h2><p>Sign in with an account that has the required role, or return to your role-specific dashboard.</p><Link className="button" to="/dashboard">Go to my dashboard <ArrowRight size={16}/></Link></section>; return <>{children}</> }
function Dashboard({user}:{user:User|null}) { const [assessments,setAssessments]=useState<Assessment[]>([]);const [error,setError]=useState('');useEffect(()=>{if(user?.role==='patient')api<Assessment[]>('/assessments/').then(setAssessments).catch(e=>setError(e.message))},[user]);if(!user)return <Protected user={user}/>;if(user.role==='doctor')return <DoctorDashboard user={user}/>;if(user.role==='admin')return <AdminDashboard user={user}/>;if(user.role!=='patient')return <Navigate to="/" replace/>;return <Protected user={user} roles={['patient']}><section className="dashboard-page"><div className="dashboard-heading"><div><span className="eyebrow">YOUR SMARTCARE SPACE</span><h1>Hello, {user.first_name||user.username}.</h1><p>Your health activity and recent check-ins.</p></div></div><div className="history-panel"><div className="panel-heading"><div><span className="eyebrow">YOUR PRIVATE RECORD</span><h2>Recent assessments</h2></div><Link to="/assessment">New assessment <ArrowRight size={15}/></Link></div>{error?<p className="alert error">{error}</p>:assessments.length?assessments.slice(0,4).map(a=><div className="assessment-row" key={a.id}><span className={a.emergency?'severity-dot urgent':'severity-dot'}/><div><b>{a.symptoms.join(', ')}</b><small>{new Date(a.created_at).toLocaleDateString()} · {a.severity} severity</small></div><span className="row-arrow"><ArrowRight size={16}/></span></div>):<div className="empty-state"><span className="empty-icon"><CalendarDays/></span><b>No assessments yet</b><p>Completed check-ins will appear here for you to revisit.</p><Link to="/assessment" className="text-link">Start your first check-in <ArrowRight size={15}/></Link></div>}</div></section></Protected> }

function AdminDashboard({user}:{user:User}){
  const [stats,setStats]=useState<AdminStats|null>(null)
  const [error,setError]=useState('')
  useEffect(()=>{api<AdminStats>('/admin/dashboard/').then(setStats).catch(e=>setError(e.message))},[])
  const adminUrl=new URL('/admin/',API_BASE_URL).toString()
  const cards=stats?[["Total users",stats.total_users],["Patients",stats.total_patients],["Doctors",`${stats.verified_doctors} verified / ${stats.total_doctors}`],["Facilities",`${stats.verified_facilities} verified / ${stats.total_facilities}`],["Facilities awaiting approval",stats.pending_facilities],["Appointments",stats.total_appointments],["Pending appointments",stats.pending_appointments],["Completed appointments",stats.completed_appointments],["Symptom assessments",stats.symptom_assessments],["Chat sessions",stats.chat_sessions]]:[]
  return <section className="dashboard-page"><div className="dashboard-heading"><div><span className="eyebrow">ADMINISTRATION</span><h1>Welcome, {user.first_name||user.username}.</h1><p>Monitor activity and manage verified content.</p></div><a className="button" href={adminUrl} target="_blank" rel="noreferrer">Open management console <ArrowRight size={16}/></a></div>{error&&<div className="alert error">{error}</div>}<div className="dashboard-card primary-card doctor-verification-shortcut"><span className="dashboard-card-icon"><ShieldCheck/></span><span className="card-kicker">DOCTOR ONBOARDING</span><h3>Verify doctor profiles</h3><p>Create missing doctor profiles, review submitted information, and verify doctors before they appear in the directory.</p><span className="card-link"><a href="#doctor-verification">Verify doctor profiles</a> · <a href="#doctor-verification">Doctor approvals</a> · <a href="#facility-management">Facility approvals</a></span></div>{!stats&&!error&&<p className="loading-state">Loading dashboard statistics…</p>}<div className="admin-stats-grid">{cards.map(([label,value])=><article className="admin-stat-card" key={String(label)}><span>{label}</span><strong>{value}</strong></article>)}</div><div className="history-panel"><div className="panel-heading"><div><span className="eyebrow">CONTENT MANAGEMENT</span><h2>Administrator tools</h2></div></div><p className="admin-note">Use the management console to review users, verify doctor and facility listings, publish sourced health articles, and manage appointment records. Only publish information that has been verified.</p><a className="text-link" href={adminUrl} target="_blank" rel="noreferrer">Open Django admin <ArrowRight size={15}/></a></div><AdminResourceManager/></section>
}

function DoctorDashboard({user}:{user:User}) {
  const [appointments,setAppointments]=useState<Appointment[]>([])
  const [slots,setSlots]=useState<AppointmentSlot[]>([])
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  async function refresh(){
    try{const [a,s]=await Promise.all([api<Appointment[]>('/appointments/'),api<AppointmentSlot[]>('/appointments/slots/?manage=true')]);setAppointments(a);setSlots(s)}
    catch(e){setError(e instanceof Error?e.message:'Unable to load your doctor workspace.')}
  }
  useEffect(()=>{void refresh()},[user])
  async function updateStatus(id:number,next:Appointment['status']){
    setError('');setNotice('')
    try{await api<Appointment>(`/appointments/${id}/status/`,{method:'PATCH',body:JSON.stringify({status:next})});setNotice(`Appointment ${next}.`);await refresh()}
    catch(e){setError(e instanceof Error?e.message:'Unable to update appointment.')}
  }
  async function addAvailability(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setError('');setNotice('')
    const formElement=e.currentTarget;const form=new FormData(formElement)
    try{await api<AppointmentSlot>('/appointments/slots/',{method:'POST',body:JSON.stringify({appointment_date:form.get('appointment_date'),start_time:form.get('start_time')})});formElement.reset();setNotice('Availability added.');await refresh()}
    catch(e){setError(e instanceof Error?e.message:'Unable to add availability.')}
    finally{setBusy(false)}
  }
  async function toggleSlot(slot:AppointmentSlot){
    setError('');setNotice('')
    try{await api<AppointmentSlot>(`/appointments/slots/${slot.id}/`,{method:'PATCH',body:JSON.stringify({enabled:!slot.enabled})});setNotice('Availability updated.');await refresh()}
    catch(e){setError(e instanceof Error?e.message:'Unable to update availability.')}
  }
  return <section className="dashboard-page"><div className="dashboard-heading"><div><span className="eyebrow">DOCTOR WORKSPACE</span><h1>Welcome, {user.first_name||user.username}.</h1><p>Manage appointment requests and your bookable times.</p></div></div>{error&&<div className="alert error">{error}</div>}{notice&&<div className="alert success">{notice}</div>}<div className="history-panel doctor-messages-promo"><div><span className="eyebrow">PATIENT COMMUNICATION</span><h2>Secure messages</h2><p>Read and reply to private patient conversations.</p></div><Link className="button button-small" to="/messages">Open patient messages <ArrowRight size={15}/></Link></div><div className="history-panel"><div className="panel-heading"><div><span className="eyebrow">SCHEDULE</span><h2>Publish availability</h2></div></div><form className="slot-form" onSubmit={addAvailability}><label>Date<input type="date" name="appointment_date" min={new Date().toISOString().slice(0,10)} required/></label><label>Start time<input type="time" name="start_time" required/></label><button className="button" disabled={busy}>{busy?'Saving…':'Add available time'}</button></form><div className="slot-list">{slots.length?slots.map(slot=><div className="slot-item" key={slot.id}><span><CalendarDays size={15}/>{slot.appointment_date}</span><span><Clock size={15}/>{slot.start_time.slice(0,5)}</span><span>{slot.booked?'Booked':slot.enabled?'Available':'Unavailable'}</span>{!slot.booked&&<button className="text-button" onClick={()=>void toggleSlot(slot)}>{slot.enabled?'Disable':'Enable'}</button>}</div>):<div className="empty-state"><b>No future slots yet</b><p>Add dates and times to let patients request appointments.</p></div>}</div></div><div className="history-panel"><div className="panel-heading"><div><span className="eyebrow">PATIENT REQUESTS</span><h2>Appointments</h2></div></div>{appointments.length?appointments.map(a=><article className="appointment-card" key={a.id}><div className="appointment-card-top"><div><b>{a.patient_name}</b><small>{a.appointment_date} · {a.start_time.slice(0,5)}</small></div><span className={`status-badge status-${a.status}`}>{a.status}</span></div><p>{a.reason}</p>{a.status==='pending'&&<div className="appointment-actions"><button className="button button-small" onClick={()=>void updateStatus(a.id,'confirmed')}>Confirm</button><button className="button button-small button-danger" onClick={()=>void updateStatus(a.id,'rejected')}>Reject</button></div>}{a.status==='confirmed'&&<div className="appointment-actions"><button className="button button-small" onClick={()=>void updateStatus(a.id,'completed')}>Mark completed</button><button className="button button-small button-outline" onClick={()=>void updateStatus(a.id,'cancelled')}>Cancel</button></div>}</article>):<div className="empty-state"><b>No appointment requests</b><p>New patient requests will appear here.</p></div>}</div></section>
}

function AppointmentsPage({user}:{user:User|null}){
  return <Protected user={user}>{user?.role==='doctor'?<DoctorDashboard user={user}/>:user?.role==='patient'?<PatientAppointments/>:<section className="content-page"><div className="empty-state"><b>Appointment management</b><p>Administrators can review appointments in the Django admin.</p></div></section>}</Protected>
}

function PatientAppointments(){
  const [doctors,setDoctors]=useState<Doctor[]>([])
  const [doctorId,setDoctorId]=useState('')
  const [date,setDate]=useState('')
  const [slots,setSlots]=useState<AppointmentSlot[]>([])
  const [appointments,setAppointments]=useState<Appointment[]>([])
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  useEffect(()=>{Promise.all([api<Doctor[]>('/doctors/'),api<Appointment[]>('/appointments/')]).then(([d,a])=>{setDoctors(d);setAppointments(a);if(d.length)setDoctorId(String(d[0].id))}).catch(e=>setError(e.message))},[])
  useEffect(()=>{if(!doctorId){setSlots([]);return}const params=new URLSearchParams({doctor:doctorId});if(date)params.set('date',date);api<AppointmentSlot[]>(`/appointments/slots/?${params.toString()}`).then(setSlots).catch(e=>setError(e.message))},[doctorId,date])
  async function book(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setError('');setNotice('');setBusy(true)
    const formElement=e.currentTarget;const form=new FormData(formElement)
    try{const appointment=await api<Appointment>('/appointments/',{method:'POST',body:JSON.stringify({slot:Number(form.get('slot')),reason:form.get('reason')})});setAppointments(prev=>[...prev,appointment]);setNotice('Appointment request submitted. The doctor must confirm it.');formElement.reset();if(doctorId){const params=new URLSearchParams({doctor:doctorId});if(date)params.set('date',date);setSlots(await api<AppointmentSlot[]>(`/appointments/slots/?${params.toString()}`))}}
    catch(e){setError(e instanceof Error?e.message:'Unable to book this time. Please refresh availability.')}
    finally{setBusy(false)}
  }
  async function cancel(id:number){setError('');setNotice('');try{const result=await api<Appointment>(`/appointments/${id}/status/`,{method:'PATCH',body:JSON.stringify({status:'cancelled'})});setAppointments(prev=>prev.map(a=>a.id===id?result:a));setNotice('Appointment cancelled.')}catch(e){setError(e instanceof Error?e.message:'Unable to cancel appointment.')}}
  return <section className="content-page"><div className="page-intro"><span className="eyebrow">YOUR CARE</span><h1>Appointments<br/><em>made a little simpler.</em></h1><p>Choose a verified doctor and an available time. Requests remain pending until the doctor responds.</p></div>{error&&<div className="alert error" role="alert">{error}</div>}{notice&&<div className="alert success" role="status" aria-live="polite">{notice}</div>}<form className="assessment-form booking-form" onSubmit={book} aria-busy={busy}><label>Choose a doctor<select value={doctorId} onChange={e=>setDoctorId(e.target.value)} required><option value="">Select a doctor</option>{doctors.map(d=><option key={d.id} value={d.id}>{d.name} — {d.specialization}{d.location?` (${d.location})`:''}</option>)}</select></label><div className="two-fields"><label>Filter availability by date<input type="date" value={date} min={new Date().toISOString().slice(0,10)} onChange={e=>setDate(e.target.value)}/></label><label>Available time<select name="slot" defaultValue="" required><option value="" disabled>{slots.length?'Choose a time':'No available times'}</option>{slots.map(s=><option key={s.id} value={s.id}>{s.appointment_date} · {s.start_time.slice(0,5)}{s.facility_name?` · ${s.facility_name}`:''}</option>)}</select></label></div><label>Reason for appointment<textarea name="reason" rows={3} maxLength={2000} required placeholder="Briefly describe why you’re requesting an appointment."/></label>{busy&&<p role="status" aria-live="polite">Submitting appointment request…</p>}<button className="button" disabled={busy||!slots.length}>{busy?'Submitting…':'Request appointment'} <ArrowRight size={17}/></button></form><div className="history-panel"><div className="panel-heading"><div><span className="eyebrow">YOUR REQUESTS</span><h2>Appointment status</h2></div></div>{appointments.length?appointments.map(a=><article className="appointment-card" key={a.id}><div className="appointment-card-top"><div><b>{a.doctor_name}</b><small>{a.specialization} · {a.appointment_date} · {a.start_time.slice(0,5)}</small></div><span className={`status-badge status-${a.status}`}>{a.status}</span></div><p>{a.reason}</p>{['pending','confirmed'].includes(a.status)&&<button className="text-button danger-text" aria-label={`Cancel appointment with ${a.doctor_name} on ${a.appointment_date}`} onClick={()=>void cancel(a.id)}>Cancel appointment</button>}</article>):<div className="empty-state"><b>No appointments yet</b><p>Once you submit a request, its status will appear here.</p></div>}</div></section>
}

function AssessmentPage({user}:{user:User|null}) { const [result,setResult]=useState<Assessment|null>(null);const[history,setHistory]=useState<Assessment[]>([]);const[error,setError]=useState('');const[busy,setBusy]=useState(false);useEffect(()=>{if(user)api<Assessment[]>('/assessments/').then(setHistory).catch(()=>{})},[user]);async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();setError('');setBusy(true);const f=new FormData(e.currentTarget);const symptoms=String(f.get('symptoms')).split(',').map(s=>s.trim()).filter(Boolean);try{const a=await api<Assessment>('/assessments/',{method:'POST',body:JSON.stringify({symptoms,duration:f.get('duration'),severity:f.get('severity'),additional_information:f.get('additional_information')})});setResult(a);setHistory([a,...history])}catch(e){setError(e instanceof Error?e.message:'Unable to save assessment.')}finally{setBusy(false)}}return <Protected user={user}><section className="content-page"><div className="page-intro"><span className="eyebrow">A GUIDED CHECK-IN</span><h1>Let’s understand<br/><em>what you’re feeling.</em></h1><p>Share a few details to organize your symptoms and consider a safe next step.</p></div>{result?<div className={result.emergency?'result-card urgent-result':'result-card'}><div className="result-title"><span className="result-check"><CheckCircle2/></span><div><span className="eyebrow">YOUR PRELIMINARY SUMMARY</span><h2>{result.emergency?'Urgent symptoms reported':'Assessment recorded'}</h2></div></div><div className="result-field"><small>Reported symptoms</small><p>{result.symptoms.join(', ')}</p></div><div className="result-field"><small>Preliminary analysis</small><p>{result.analysis}</p></div><div className="result-field next-step"><small>Recommended next step</small><p>{result.recommendation}</p></div><p className="disclaimer">{result.emergency?'Emergency guidance takes priority.':'This information is for preliminary guidance and does not constitute a medical diagnosis.'}</p><div className="referral-panel"><h3>Verified facility listings</h3><p>{result.referral_notice}</p>{result.suggested_facilities.length?result.suggested_facilities.map(f=><div className="referral-item" key={f.id}><div><b>{f.name}</b><small>{f.location}{f.address?` · ${f.address}`:''}</small>{f.services?.length>0&&<small>Services: {f.services.join(', ')}</small>}</div><div>{f.phone&&<a href={`tel:${f.phone}`} className="text-link">{f.phone}</a>}{f.emergency_available&&<small className="emergency-tag">Emergency availability listed</small>}</div></div>):<p className="referral-empty">No matching verified facilities are listed. {result.emergency?'Seek emergency care immediately; do not wait for directory information.':'Ask a local health professional for care options.'}</p>}</div><button className="button button-outline" onClick={()=>setResult(null)}>Start another assessment</button></div>:<form className="assessment-form" onSubmit={submit}><label>What symptoms are you experiencing?<span className="hint">Separate multiple symptoms with commas.</span><textarea name="symptoms" placeholder="For example: headache, fever, tiredness" required rows={3}/></label><label>How long have you had these symptoms?<input name="duration" placeholder="For example: since yesterday, about 3 days"/></label><label>How severe do they feel?<select name="severity" defaultValue="moderate"><option value="mild">Mild</option><option value="moderate">Moderate</option><option value="severe">Severe</option></select></label><label>Anything else you’d like to add?<textarea name="additional_information" rows={3} placeholder="Optional details that may help you describe how you feel."/></label>{error&&<div className="alert error">{error}</div>}<p className="form-note"><ShieldCheck size={16}/> Your assessment is private and only visible to your account.</p><button className="button" disabled={busy}>{busy?'Saving…':'Review my symptoms'} <ArrowRight size={17}/></button></form>}<div className="disclaimer-banner"><ShieldCheck/><p><b>Not a medical diagnosis.</b> SmartCare offers preliminary guidance only. If symptoms are severe, worsening, or you feel unsafe, seek professional care.</p></div>{history.length>0&&<div className="history-panel"><h2>Previous assessments</h2>{history.slice(0,5).map(a=><div className="assessment-row" key={a.id}><span className={a.emergency?'severity-dot urgent':'severity-dot'}/><div><b>{a.symptoms.join(', ')}</b><small>{new Date(a.created_at).toLocaleDateString()}</small></div><span className="severity-label">{a.severity}</span></div>)}</div>}</section></Protected> }

function Chat({ user }: { user: User | null }) {
  const [current, setCurrent] = useState<number | null>(null)
  const [items, setItems] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!user) return
    api<ChatSession[]>('/chat/sessions/').then(async rows => {
      if (rows.length) {
        setCurrent(rows[0].id)
        setItems(rows[0].messages)
      } else {
        const session = await api<ChatSession>('/chat/sessions/', { method: 'POST', body: JSON.stringify({}) })
        setCurrent(session.id)
      }
    }).catch(reason => setError(reason instanceof Error ? reason.message : 'Unable to load chat.'))
  }, [user])

  async function newSession() {
    try {
      const session = await api<ChatSession>('/chat/sessions/', { method: 'POST', body: JSON.stringify({}) })
      setCurrent(session.id)
      setItems([])
      setError('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to create chat.')
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!input.trim() || !current) return
    const text = input.trim()
    setInput('')
    setError('')
    setItems(previous => [...previous, { id: Date.now(), sender: 'user', message: text, timestamp: new Date().toISOString() }])
    setBusy(true)
    try {
      const response = await api<{ message: ChatMessage }>(`/chat/sessions/${current}/messages/`, { method: 'POST', body: JSON.stringify({ message: text }) })
      setItems(previous => [...previous, response.message])
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to send message.')
    } finally {
      setBusy(false)
    }
  }

  return <Protected user={user} roles={['patient', 'admin']}>
    <section className="chat-page">
      <div className="chat-heading">
        <div><span className="eyebrow">A PRIVATE SPACE TO TALK</span><h1>Chat with SmartCare</h1><p>Tell us what’s concerning you. You can describe symptoms naturally.</p></div>
        <button type="button" className="button button-outline" onClick={() => void newSession()}>New conversation</button>
      </div>
      <div className="chat-shell">
        <div className="chat-status"><span className="assistant-avatar" aria-hidden="true"><HeartPulse size={19}/></span><div><b>SmartCare AI</b><small>Health information assistant</small></div><ShieldCheck className="chat-shield" size={18} aria-hidden="true"/></div>
        <div className="chat-messages" role="log" aria-label="Conversation with SmartCare" aria-live="polite" aria-relevant="additions">
          <div className="message assistant-message"><span className="message-avatar" aria-hidden="true"><HeartPulse size={15}/></span><div><p>Hello{user?.first_name ? `, ${user.first_name}` : ''}. I’m here to offer preliminary health information. What’s been going on?</p><small>Not a doctor · Not a diagnosis</small></div></div>
          {items.map(message => <div className={`message ${message.sender === 'user' ? 'user-message' : 'assistant-message'}`} key={message.id}>
            {message.sender === 'assistant' && <span className="message-avatar" aria-hidden="true"><HeartPulse size={15}/></span>}
            <div><p>{message.message}</p>{message.sender === 'assistant' && <small>Preliminary guidance only</small>}</div>
          </div>)}
          {busy && <div className="message assistant-message"><span className="message-avatar" aria-hidden="true"><HeartPulse size={15}/></span><div className="typing" role="status">SmartCare is preparing a response…</div></div>}
        </div>
        <form className="chat-composer" onSubmit={event => void send(event)}>
          <input value={input} onChange={event => setInput(event.target.value)} placeholder="Type a message about how you’re feeling…" maxLength={5000} aria-label="Message SmartCare"/>
          <button type="submit" disabled={busy || !input.trim()} aria-label="Send message"><ArrowRight size={19} aria-hidden="true"/></button>
        </form>
        {error && <div className="chat-error" role="alert">{error}</div>}
        <p className="chat-disclaimer">If you have severe difficulty breathing, chest pain, fainting, heavy bleeding, or another emergency, seek emergency medical care immediately.</p>
      </div>
      <div className="chat-suggestions"><span>Not sure where to start?</span><button type="button" onClick={() => setInput('I would like to describe some symptoms.')}>I have symptoms</button><button type="button" onClick={() => setInput('I would like to know what health information is available.')}>I have a health question</button></div>
    </section>
  </Protected>
}

function Directory({kind,user}:{kind:'doctors'|'facilities';user:User|null}) { const[query,setQuery]=useState('');const[location,setLocation]=useState('');const[specialization,setSpecialization]=useState('');const[facilityType,setFacilityType]=useState('');const[data,setData]=useState<Doctor[]|Facility[]>([]);const[loading,setLoading]=useState(true);const[error,setError]=useState('');useEffect(()=>{setLoading(true);setError('');const params=new URLSearchParams();if(query)params.set('search',query);if(location)params.set('location',location);if(kind==='doctors'&&specialization)params.set('specialization',specialization);if(kind==='facilities'&&facilityType)params.set('type',facilityType);const timer=setTimeout(()=>api<Doctor[]|Facility[]>(`/${kind}/?${params.toString()}`).then(setData).catch(e=>setError(e.message)).finally(()=>setLoading(false)),250);return()=>clearTimeout(timer)},[kind,query,location,specialization,facilityType]);const doctors=kind==='doctors';return <section className="content-page directory-page"><div className="page-intro"><span className="eyebrow">{doctors?'DOCTOR DIRECTORY':'HEALTHCARE DIRECTORY'}</span><h1>{doctors?'Find a doctor':'Find a facility'}<br/><em>near your community.</em></h1><p>Browse listings that have been added and verified by SmartCare administrators.</p></div><div className="directory-filters"><div className="search-bar"><Search size={20}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={doctors?'Search doctor name':'Search facility name'} aria-label={doctors?'Search doctor name':'Search facility name'}/>{query&&<button onClick={()=>setQuery('')} aria-label="Clear search"><X size={17}/></button>}</div><input className="filter-input" value={location} onChange={e=>setLocation(e.target.value)} placeholder="Filter by location" aria-label="Filter by location"/>{doctors?<input className="filter-input" value={specialization} onChange={e=>setSpecialization(e.target.value)} placeholder="Specialization" aria-label="Filter by specialization"/>:<select className="filter-input" value={facilityType} onChange={e=>setFacilityType(e.target.value)} aria-label="Filter by facility type"><option value="">All facility types</option><option value="hospital">Hospital</option><option value="clinic">Clinic</option><option value="health_centre">Health centre</option><option value="other">Other</option></select>}</div>{error?<div className="alert error">{error}</div>:loading?<p className="loading-state">Loading directory…</p>:data.length===0?<div className="empty-state directory-empty"><span className="empty-icon">{doctors?<Stethoscope/>:<Hospital/>}</span><b>{query||location||specialization||facilityType?'No matching listings':'No verified listings yet'}</b><p>{query||location||specialization||facilityType?'Try adjusting your search or filters.':'Verified listings will appear here when they are added by an administrator. No facility information is fabricated.'}</p></div>:<div className="directory-grid">{doctors?(data as Doctor[]).map(d=><article className="directory-card" key={d.id}><div className="directory-card-head">{d.photo_url?<img className="doctor-photo" src={d.photo_url} alt={d.name} loading="lazy" referrerPolicy="no-referrer"/>:<span className="doctor-avatar"><Stethoscope/></span>}<span className="verified-badge"><CheckCircle2 size={14}/> Verified</span></div><h3>{d.name}</h3><p className="specialty">{d.specialization}</p><div className="directory-details">{d.qualifications&&<span>{d.qualifications}</span>}{d.years_experience>0&&<span>{d.years_experience} years’ experience</span>}{d.facility_name&&<span><Hospital size={15}/>{d.facility_name}</span>}{d.location&&<span>{d.location}</span>}{d.availability&&<span>Availability: {d.availability}</span>}</div>{d.professional_description&&<p className="directory-description">{d.professional_description}</p>}{user?.role==='patient'&&<Link className="button button-small" to={`/messages?doctor=${d.id}`}>Message doctor <MessageCircle size={14}/></Link>}</article>):(data as Facility[]).map(f=><article className="directory-card" key={f.id}><div className="directory-card-head"><span className="doctor-avatar facility-avatar"><Hospital/></span><span className="verified-badge"><CheckCircle2 size={14}/> Verified</span></div><h3>{f.name}</h3><p className="specialty">{f.facility_type.replace('_',' ')}</p><div className="directory-details">{f.address&&<span>{f.address}</span>}{f.location&&<span>{f.location}</span>}{f.phone&&<a href={`tel:${f.phone}`}>{f.phone}</a>}{f.opening_hours&&<span>Hours: {f.opening_hours}</span>}{f.emergency_available&&<span className="emergency-tag">Emergency availability listed</span>}{f.services?.length>0&&<span>Services: {f.services.join(', ')}</span>}</div></article>)}</div>}</section> }

function Health() { const[articles,setArticles]=useState<Article[]>([]);const[error,setError]=useState('');useEffect(()=>{api<Article[]>('/articles/').then(setArticles).catch(e=>setError(e.message))},[]);return <section className="content-page"><div className="page-intro"><span className="eyebrow">HEALTH INFORMATION</span><h1>Knowledge for<br/><em>everyday wellbeing.</em></h1><p>Administrator-managed health information. Read the sources and speak with a health professional when you need care.</p></div>{error?<div className="alert error">{error}</div>:articles.length===0?<div className="empty-state"><span className="empty-icon"><HeartPulse/></span><b>Health articles are being prepared</b><p>Published articles reviewed by the SmartCare team will be available here.</p></div>:<div className="article-grid">{articles.map(a=><article className="article-card" key={a.id}><span className="article-category">{a.category.replace('_',' ')}</span><h2>{a.title}</h2><p className="article-content">{a.content}</p>{a.source&&<p className="article-source">Source: {a.source}</p>}{a.when_to_seek_care&&<div className="article-care"><b>When to seek care</b><p>{a.when_to_seek_care}</p></div>}</article>)}</div>}</section> }

function Profile({user,onUpdate}:{user:User|null;onUpdate:(u:User)=>void}) {
  const [notice,setNotice]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  const [professional,setProfessional]=useState({specialization:'',qualifications:'',years_experience:0,photo_url:'',professional_description:'',availability:''})
  const [professionalError,setProfessionalError]=useState(''),[professionalNotice,setProfessionalNotice]=useState(''),[professionalBusy,setProfessionalBusy]=useState(false)
  useEffect(()=>{if(user?.role!=='doctor')return;api<typeof professional & {verified:boolean}>('/doctors/me/').then(profile=>setProfessional(current=>({...current,...profile}))).catch(e=>setProfessionalError(e instanceof Error?e.message:'Unable to load professional profile'))},[user?.id,user?.role])
  if(!user)return <Protected user={user}><></></Protected>
  async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();setNotice('');setError('');setBusy(true);const data=Object.fromEntries(new FormData(e.currentTarget).entries());try{const updated=await api<User>('/auth/me/',{method:'PATCH',body:JSON.stringify(data)});onUpdate(updated);setNotice('Your profile has been updated.')}catch(e){setError(e instanceof Error?e.message:'Unable to update profile')}finally{setBusy(false)}}
  async function saveProfessional(e:FormEvent<HTMLFormElement>){e.preventDefault();setProfessionalBusy(true);setProfessionalError('');setProfessionalNotice('');try{const saved=await api<typeof professional & {verified:boolean}>('/doctors/me/',{method:'PATCH',body:JSON.stringify({...professional,years_experience:Number(professional.years_experience)})});setProfessional(current=>({...current,...saved}));setProfessionalNotice('Professional profile saved. Verification status is managed by SmartCare administrators.')}catch(reason){setProfessionalError(reason instanceof Error?reason.message:'Unable to save professional profile')}finally{setProfessionalBusy(false)}}
  return <Protected user={user}><section className="content-page profile-page"><div className="page-intro"><span className="eyebrow">YOUR ACCOUNT</span><h1>{user.role==='doctor'?'Professional profile.':'Your profile.'}</h1><p>Keep your contact details up to date. Your information is private to your account.</p></div><form className="assessment-form profile-form" onSubmit={submit}><div className="two-fields"><label>First name<input name="first_name" defaultValue={user.first_name}/></label><label>Last name<input name="last_name" defaultValue={user.last_name}/></label></div><label>Email<input type="email" name="email" defaultValue={user.email}/></label><label>Phone<input name="phone" defaultValue={user.phone}/></label><label>Location<input name="location" defaultValue={user.location}/></label><div className="two-fields"><label>Date of birth<input type="date" name="date_of_birth" defaultValue={user.date_of_birth||''}/></label><label>Gender (optional)<input name="gender" defaultValue={user.gender||''}/></label></div>{error&&<div className="alert error">{error}</div>}{notice&&<div className="alert success">{notice}</div>}<button className="button" disabled={busy}>{busy?'Saving…':'Save profile'}</button></form>{user.role==='doctor'&&<><div className="page-intro"><span className="eyebrow">CLINICAL DETAILS</span><h2>Your professional information</h2><p>Keep these details accurate. Only an administrator can verify your public doctor listing.</p></div><form className="assessment-form profile-form" onSubmit={saveProfessional}><label>Specialization<input required maxLength={120} value={professional.specialization} onChange={e=>setProfessional({...professional,specialization:e.target.value})}/></label><label>Qualifications<textarea value={professional.qualifications} onChange={e=>setProfessional({...professional,qualifications:e.target.value})}/></label><div className="two-fields"><label>Years of experience<input type="number" min={0} max={100} value={professional.years_experience} onChange={e=>setProfessional({...professional,years_experience:Number(e.target.value)})}/></label><label>Profile photo URL<input type="url" value={professional.photo_url} onChange={e=>setProfessional({...professional,photo_url:e.target.value})}/></label></div><label>Professional description<textarea value={professional.professional_description} onChange={e=>setProfessional({...professional,professional_description:e.target.value})}/></label><label>Availability information<input value={professional.availability} onChange={e=>setProfessional({...professional,availability:e.target.value})}/></label>{professionalError&&<div className="alert error">{professionalError}</div>}{professionalNotice&&<div className="alert success">{professionalNotice}</div>}<button className="button" disabled={professionalBusy}>{professionalBusy?'Saving…':'Save professional information'}</button></form></>}</section></Protected>
}
function Footer(){return <footer className="footer"><Link to="/" className="brand"><span className="brand-mark"><HeartPulse size={18}/></span><span>SmartCare <b>AI</b></span></Link><p>Your Intelligent Healthcare Companion</p><span className="footer-disclaimer">For preliminary guidance only. Not a substitute for professional medical care.</span><span className="copyright">© {new Date().getFullYear()} SmartCare AI</span></footer>}
export default App
