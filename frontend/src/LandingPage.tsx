import { Activity, ArrowRight, BookOpen, CalendarDays, CheckCircle2, HeartPulse, Hospital, MessageCircle, ShieldCheck, Stethoscope } from 'lucide-react'
import { Link } from 'react-router-dom'
import { User } from './api'

export default function LandingPage({ user }: { user: User | null }) {
  const assessmentLink = user ? '/assessment' : '/register'
  const chatLink = user ? '/chat' : '/register'
  return <div className="landing-page">
    <section className="landing-hero">
      <div className="landing-copy">
        <div className="landing-eyebrow"><span/> YOUR HEALTH, ONE STEP AT A TIME</div>
        <h1>Your intelligent<br/><em>healthcare companion.</em></h1>
        <p>Make sense of what you’re feeling, find useful health information, and explore care options. SmartCare offers a thoughtful place to start—not a diagnosis.</p>
        <div className="landing-actions">
          <Link className="button" to={assessmentLink}><Activity size={18}/> Get started <ArrowRight size={16}/></Link>
          <Link className="landing-login" to="/doctors">Find a doctor</Link>
          <Link className="landing-login" to={user ? '/dashboard' : '/login'}>{user ? 'Go to my dashboard' : 'I already have an account'}</Link>
        </div>
        <div className="landing-assurance"><ShieldCheck size={17}/><span>Private account access</span><i/> <span>Professional care comes first</span></div>
      </div>
      <div className="landing-art" aria-label="SmartCare app preview" role="img">
        <div className="landing-orbit landing-orbit-one"/><div className="landing-orbit landing-orbit-two"/>
        <div className="landing-preview">
          <div className="preview-top"><span className="preview-mark"><HeartPulse size={18}/></span><span><b>SmartCare</b><small>YOUR HEALTH COMPANION</small></span><span className="preview-shield"><ShieldCheck size={17}/></span></div>
          <div className="preview-greeting"><small>A PLACE TO START</small><h2>What’s on your mind today?</h2><p>Take a moment to describe how you’re feeling.</p></div>
          <div className="preview-action"><span><Activity size={17}/></span><div><b>Check symptoms</b><small>Organize what you’re experiencing</small></div><ArrowRight size={16}/></div>
          <div className="preview-action"><span><BookOpen size={17}/></span><div><b>Explore health information</b><small>Browse articles and sources</small></div><ArrowRight size={16}/></div>
          <div className="preview-note"><ShieldCheck size={14}/> Preliminary guidance only</div>
        </div>
        <div className="landing-float"><span><CheckCircle2 size={16}/></span><div><b>One step at a time</b><small>Supportive, not a diagnosis</small></div></div>
      </div>
    </section>

    <section className="landing-shortcuts" aria-label="Explore SmartCare">
      <Link to={assessmentLink} className="landing-shortcut"><span className="shortcut-icon shortcut-mint"><Activity/></span><span><b>Check symptoms</b><small>Organize what you’re experiencing</small></span><ArrowRight/></Link>
      <Link to="/doctors" className="landing-shortcut"><span className="shortcut-icon shortcut-lilac"><Stethoscope/></span><span><b>Find a doctor</b><small>Browse listed doctor profiles</small></span><ArrowRight/></Link>
      <Link to="/facilities" className="landing-shortcut"><span className="shortcut-icon shortcut-peach"><Hospital/></span><span><b>Find a facility</b><small>Explore available care options</small></span><ArrowRight/></Link>
    </section>

    <section className="landing-how">
      <div className="landing-section-heading"><span className="landing-eyebrow">A SIMPLE PLACE TO START</span><h2>Find a little more clarity<br/><em>for your next step.</em></h2><p>Use SmartCare to organize questions and explore information. When you need care, connect with a qualified health professional.</p></div>
      <div className="landing-feature-grid">
        <article className="landing-feature"><span className="feature-count">01</span><span className="feature-icon"><Activity/></span><h3>Describe what you’re feeling</h3><p>A guided assessment can help you organize symptoms and share useful context.</p></article>
        <article className="landing-feature"><span className="feature-count">02</span><span className="feature-icon feature-icon-blue"><MessageCircle/></span><h3>Explore general guidance</h3><p>Ask a health question and receive preliminary information, clearly labeled as such.</p></article>
        <article className="landing-feature"><span className="feature-count">03</span><span className="feature-icon feature-icon-gold"><CalendarDays/></span><h3>Look through care options</h3><p>Browse listed doctors and facilities, or manage appointments through your account.</p></article>
      </div>
    </section>

    <section className="landing-info-band"><span className="landing-info-icon"><BookOpen/></span><div><span className="landing-eyebrow">LEARN AT YOUR OWN PACE</span><h2>Useful health information,<br/>with sources to explore.</h2><p>Browse administrator-managed articles and review their sources. If you have a concern, seek advice from a qualified professional.</p><Link to="/health" className="landing-inline-link">Explore health information <ArrowRight size={16}/></Link></div></section>

    <section className="landing-safety"><span className="safety-icon"><ShieldCheck/></span><div><b>SmartCare does not diagnose or replace professional care.</b><p>If you think you may be experiencing a medical emergency, contact local emergency services or go to the nearest appropriate facility now.</p><a className="landing-emergency-whatsapp" href="https://wa.me/23278684382?text=I%20need%20urgent%20health%20assistance.%20Please%20contact%20me." target="_blank" rel="noreferrer">WhatsApp emergency contact: +232 78 684382 <span>Not an emergency service; do not delay urgent care.</span></a></div><Link to={chatLink} aria-label="Open SmartCare chat"><MessageCircle size={20}/></Link></section>
  </div>
}
