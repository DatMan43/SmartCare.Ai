import { FormEvent, useEffect, useRef, useState } from 'react'
import { Camera, FileAudio, Image as ImageIcon, MessageCircle, Mic, MicOff, Phone, PhoneOff, RefreshCw, Send, Square, Video as VideoIcon } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { api, apiBlob, Doctor, DoctorConversation, DoctorMessage, User } from './api'
import './message-status.css'

export default function DoctorMessages({ user }: { user: User }) {
  const [searchParams] = useSearchParams()
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [conversations, setConversations] = useState<DoctorConversation[]>([])
  const [doctorId, setDoctorId] = useState('')
  const [activeId, setActiveId] = useState<number | null>(null)
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [recording, setRecording] = useState(false)
  const [mediaMenu, setMediaMenu] = useState<'audio' | 'image' | 'video' | null>(null)
  const audioInputRef = useRef<HTMLInputElement>(null)
  const imageCaptureRef = useRef<HTMLInputElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const videoCaptureRef = useRef<HTMLInputElement>(null)
  const videoInputRef = useRef<HTMLInputElement>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const recordingTimerRef = useRef<number | null>(null)
  const autoStartedDoctorRef = useRef<string | null>(null)

  async function refresh() {
    try {
      const threads = await api<DoctorConversation[]>('/communications/conversations/')
      setConversations(threads)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load conversations.')
    }
  }

  async function loadInitialData() {
    try {
      const threadsRequest = api<DoctorConversation[]>('/communications/conversations/')
      if (user.role === 'patient') {
        const [threads, directory] = await Promise.all([threadsRequest, api<Doctor[]>('/doctors/')])
        setConversations(threads)
        setDoctors(directory)
      } else {
        setConversations(await threadsRequest)
      }
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load conversations.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadInitialData()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh()
    }, 15000)
    return () => window.clearInterval(timer)
  }, [user.id])

  useEffect(() => {
    const requestedDoctor = searchParams.get('doctor')
    if (requestedDoctor && doctors.some((doctor) => String(doctor.id) === requestedDoctor)) {
      setDoctorId(requestedDoctor)
      if (user.role === 'patient' && autoStartedDoctorRef.current !== requestedDoctor) {
        autoStartedDoctorRef.current = requestedDoctor
        void startConversation(requestedDoctor)
      }
    }
  }, [doctors, searchParams, user.role])

  const active = conversations.find((conversation) => conversation.id === activeId) ?? null

  useEffect(() => {
    if (!activeId) return
    void api(`/communications/conversations/${activeId}/read/`, { method: 'POST' }).catch(() => undefined)
  }, [activeId, active?.messages.length])

  async function startConversation(selectedDoctorId = doctorId) {
    if (!selectedDoctorId) return
    setBusy(true)
    setError('')
    try {
      const conversation = await api<DoctorConversation>('/communications/conversations/', {
        method: 'POST',
        body: JSON.stringify({ doctor: Number(selectedDoctorId) }),
      })
      setConversations((current) => [conversation, ...current.filter((item) => item.id !== conversation.id)])
      setActiveId(conversation.id)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to start a conversation.')
    } finally {
      setBusy(false)
    }
  }

  async function uploadAttachment(file: File, kind: 'audio' | 'image' | 'video') {
    if (!active) return
    const sizeLimit = kind === 'video' ? 25 * 1024 * 1024 : 5 * 1024 * 1024
    const label = kind === 'audio' ? 'Voice notes' : kind === 'image' ? 'Photos' : 'Videos'
    if (file.size > sizeLimit) {
      setError(`${label} must be ${kind === 'video' ? '25' : '5'} MB or smaller.`)
      return
    }
    setBusy(true)
    setError('')
    setMediaMenu(null)
    try {
      const form = new FormData()
      form.append(kind, file)
      await api<DoctorMessage>(`/communications/conversations/${active.id}/messages/`, { method: 'POST', body: form })
      await refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : `Unable to send this ${kind}.`)
    } finally {
      setBusy(false)
    }
  }

  function chooseAttachment(ref: { current: HTMLInputElement | null }) {
    setMediaMenu(null)
    ref.current?.click()
  }

  async function startRecording() {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone access is unavailable in this browser. Open SmartCare in the Expo Go app or use HTTPS, then try recording again.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find((type) => MediaRecorder.isTypeSupported(type))
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      const chunks: BlobPart[] = []
      recorderRef.current = recorder
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data) }
      recorder.onstop = () => {
        if (recordingTimerRef.current !== null) window.clearTimeout(recordingTimerRef.current)
        recordingTimerRef.current = null
        stream.getTracks().forEach((track) => track.stop())
        streamRef.current = null
        recorderRef.current = null
        setRecording(false)
        const firstChunkType = chunks[0] instanceof Blob ? chunks[0].type : ''
        const type = recorder.mimeType || firstChunkType || 'audio/webm'
        const extension = type.includes('ogg') ? 'ogg' : type.includes('mp4') ? 'm4a' : 'webm'
        const note = new File(chunks, `voice-note.${extension}`, { type })
        if (note.size) void uploadAttachment(note, 'audio')
      }
      recorder.onerror = () => {
        stream.getTracks().forEach((track) => track.stop())
        streamRef.current = null
        recorderRef.current = null
        setRecording(false)
        setError('Recording failed. Check microphone permission and try again.')
      }
      recorder.start()
      setRecording(true)
      recordingTimerRef.current = window.setTimeout(() => recorder.state === 'recording' && recorder.stop(), 120_000)
      setError('')
    } catch {
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      setError('Microphone permission was denied or unavailable. You can choose an audio recording instead.')
    }
  }

  function stopRecording() {
    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.stop()
      return
    }
    const nativeBridge = (window as Window & { ReactNativeWebView?: { postMessage: (message: string) => void } }).ReactNativeWebView
    if (nativeBridge && active) nativeBridge.postMessage(JSON.stringify({ type: 'smartcare:stop-voice-note', conversationId: active.id }))
  }

  useEffect(() => {
    function handleNativeVoiceNote(event: Event) {
      const result = (event as CustomEvent<{ type: string; message?: string }>).detail
      if (!result?.type?.startsWith('smartcare:voice-note-')) return
      setRecording(false)
      if (result.type === 'smartcare:voice-note-error') setError(result.message || 'Unable to send this voice note.')
      else {
        setError('')
        if (result.type === 'smartcare:voice-note-success') void refresh()
      }
    }
    window.addEventListener('smartcare:voice-note-result', handleNativeVoiceNote)
    return () => {
      window.removeEventListener('smartcare:voice-note-result', handleNativeVoiceNote)
      if (recordingTimerRef.current !== null) window.clearTimeout(recordingTimerRef.current)
      if (recorderRef.current) {
        recorderRef.current.ondataavailable = null
        recorderRef.current.onstop = null
        recorderRef.current.onerror = null
        if (recorderRef.current.state === 'recording') recorderRef.current.stop()
      }
      streamRef.current?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const body = draft.trim()
    if (!active || !body) return
    setBusy(true)
    setError('')
    try {
      await api<DoctorMessage>(`/communications/conversations/${active.id}/messages/`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      })
      setDraft('')
      await refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to send this message.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="content-page messages-page">
    <div className="page-intro">
      <span className="eyebrow">PRIVATE CARE MESSAGES</span>
      <h1>Message a doctor.</h1>
      <p>Send a private message to a verified doctor or reply to patient messages. Replies refresh automatically while this page is open.</p>
    </div>
    {error && <div className="alert error" role="alert">{error}</div>}
    {user.role === 'patient' && <div className="message-start-bar">
      <label htmlFor="message-doctor">Choose a verified doctor</label>
      <select id="message-doctor" value={doctorId} onChange={(event) => setDoctorId(event.target.value)}>
        <option value="">Select a doctor</option>
        {doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name} — {doctor.specialization}</option>)}
      </select>
      <button type="button" className="button button-small" disabled={!doctorId || busy} onClick={() => void startConversation()}>
        <MessageCircle size={15}/> Open conversation
      </button>
    </div>}
    <VoiceCallControls conversationId={active?.id ?? null} />
    <div className="message-workspace">
      <aside className="message-inbox" aria-label="Conversations">
        <div className="message-inbox-heading"><b>{user.role === 'patient' ? 'Your doctors' : 'Patient conversations'}</b><button type="button" className="text-button" onClick={() => void refresh()} aria-label="Refresh conversations"><RefreshCw size={15}/></button></div>
        {loading ? <p className="loading-state" role="status" aria-live="polite">Loading messages…</p> : conversations.length ? conversations.map((conversation) => <button
          type="button"
          key={conversation.id}
          className={`message-thread ${activeId === conversation.id ? 'selected' : ''}`}
          aria-pressed={activeId === conversation.id}
          aria-label={`${user.role === 'patient' ? conversation.doctor_name : conversation.patient_name}${conversation.last_message ? `, latest message: ${conversation.last_message.body || (conversation.last_message.audio_url ? 'Voice note' : conversation.last_message.image_url ? 'Photo' : conversation.last_message.video_url ? 'Video' : 'Attachment')}` : ', no messages yet'}`}
          onClick={() => setActiveId(conversation.id)}
        >
          <b>{user.role === 'patient' ? conversation.doctor_name : conversation.patient_name}</b>
          <small>{conversation.last_message ? conversation.last_message.body || (conversation.last_message.audio_url ? 'Voice note' : conversation.last_message.image_url ? 'Photo' : conversation.last_message.video_url ? 'Video' : 'Message sent') : 'No messages yet — open to begin.'}</small>
        </button>) : <div className="empty-state message-empty"><b>No conversations yet</b><p>{user.role === 'patient' ? 'Choose a verified doctor above to start a private conversation.' : 'Patient conversations will appear here when started.'}</p></div>}
      </aside>
      <section className="message-thread-panel" aria-label="Selected conversation" aria-busy={busy}>
        {active ? <>
          <header className="message-thread-header"><div><b>{user.role === 'patient' ? active.doctor_name : active.patient_name}</b><small>Private text, voice, photo, and video messages</small></div><span>Refreshes every 15 seconds</span></header>
          <div className="direct-messages" role="log" aria-label={`Conversation with ${user.role === 'patient' ? active.doctor_name : active.patient_name}`} aria-live="polite" aria-relevant="additions">
            {active.messages.length ? active.messages.map((message) => <article key={message.id} className={`direct-message ${message.sender === user.id ? 'mine' : ''}`}>
              <small>{message.sender === user.id ? 'You' : message.sender_name} · {new Date(message.created_at).toLocaleString()}{message.sender === user.id ? <span className={message.delivery_status === 'read' ? 'message-read-checks' : 'message-checks'} aria-label={message.delivery_status === 'read' ? 'Read' : message.delivery_status === 'delivered' ? 'Delivered' : 'Sent'}>{message.delivery_status === 'sent' ? '✓' : '✓✓'}</span> : null}</small>
              {message.body && <p>{message.body}</p>}
              {message.audio_url && <VoiceNotePlayer path={message.audio_url} />}
              {message.image_url && <MessageMedia path={message.image_url} kind="image" />}
              {message.video_url && <MessageMedia path={message.video_url} kind="video" />}
            </article>) : <div className="empty-state"><b>Conversation started</b><p>Send a message to begin.</p></div>}
          </div>
          <form className="direct-message-form" onSubmit={sendMessage}>
            <div className="message-attachment-toolbar" role="group" aria-label="Add an attachment">
              <input ref={audioInputRef} className="attachment-input" type="file" aria-label="Choose audio file" accept="audio/*,.3gp,.aac,.amr,.caf,.flac,.m4a,.mp3,.mp4,.ogg,.opus,.wav,.webm" disabled={busy} onChange={(event) => {const file=event.currentTarget.files?.[0];if(file)void uploadAttachment(file,'audio');event.currentTarget.value=''}} />
              <input ref={imageCaptureRef} className="attachment-input" type="file" aria-label="Take a photo" accept="image/jpeg,image/png,image/webp" capture="environment" disabled={busy} onChange={(event) => {const file=event.currentTarget.files?.[0];if(file)void uploadAttachment(file,'image');event.currentTarget.value=''}} />
              <input ref={imageInputRef} className="attachment-input" type="file" aria-label="Choose photo" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => {const file=event.currentTarget.files?.[0];if(file)void uploadAttachment(file,'image');event.currentTarget.value=''}} />
              <input ref={videoCaptureRef} className="attachment-input" type="file" aria-label="Record video" accept="video/mp4,video/quicktime,video/webm,video/3gpp,.mp4,.mov,.m4v,.webm,.3gp" capture="environment" disabled={busy} onChange={(event) => {const file=event.currentTarget.files?.[0];if(file)void uploadAttachment(file,'video');event.currentTarget.value=''}} />
              <input ref={videoInputRef} className="attachment-input" type="file" aria-label="Choose video file" accept="video/mp4,video/quicktime,video/webm,video/3gpp,.mp4,.mov,.m4v,.webm,.3gp" disabled={busy} onChange={(event) => {const file=event.currentTarget.files?.[0];if(file)void uploadAttachment(file,'video');event.currentTarget.value=''}} />
              {recording ? <button type="button" className="media-action-button recording" disabled={busy} onClick={stopRecording}><Square size={15}/> Stop voice recording</button> : <div className="media-action">
                <button type="button" className="media-action-button" aria-expanded={mediaMenu==='audio'} onClick={() => setMediaMenu(mediaMenu==='audio'?null:'audio')} disabled={busy}><Mic size={15}/> Voice note</button>
                {mediaMenu==='audio'&&<div className="media-menu" role="group" aria-label="Voice note options"><button type="button" onClick={()=>{setMediaMenu(null);void startRecording()}}><Mic size={15}/> Record voice note</button><button type="button" onClick={()=>chooseAttachment(audioInputRef)}><FileAudio size={15}/> Choose audio file</button></div>}
              </div>}
              <div className="media-action">
                <button type="button" className="media-action-button" aria-expanded={mediaMenu==='image'} onClick={() => setMediaMenu(mediaMenu==='image'?null:'image')} disabled={busy}><ImageIcon size={15}/> Photo</button>
                {mediaMenu==='image'&&<div className="media-menu" role="group" aria-label="Photo options"><button type="button" onClick={()=>chooseAttachment(imageCaptureRef)}><Camera size={15}/> Take a photo</button><button type="button" onClick={()=>chooseAttachment(imageInputRef)}><ImageIcon size={15}/> Choose photo</button></div>}
              </div>
              <div className="media-action">
                <button type="button" className="media-action-button" aria-expanded={mediaMenu==='video'} onClick={() => setMediaMenu(mediaMenu==='video'?null:'video')} disabled={busy}><VideoIcon size={15}/> Video</button>
                {mediaMenu==='video'&&<div className="media-menu" role="group" aria-label="Video options"><button type="button" onClick={()=>chooseAttachment(videoCaptureRef)}><Camera size={15}/> Record video</button><button type="button" onClick={()=>chooseAttachment(videoInputRef)}><VideoIcon size={15}/> Choose video file</button></div>}
              </div>
              <small>Audio/photos up to 5 MB · Video up to 25 MB. Camera recording depends on device support.</small>
            </div>
            <textarea value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={5000} rows={2} placeholder="Write a message…" aria-label="Write a message" required />
            <button className="button" disabled={busy || !draft.trim()}><Send size={16} aria-hidden="true"/>{busy ? 'Sending…' : 'Send'}</button>
          </form>
        </> : <div className="empty-state message-select-empty"><span className="empty-icon"><MessageCircle/></span><b>Select a conversation</b><p>{user.role === 'patient' ? 'Choose a doctor to open or start a private message thread.' : 'Select a patient thread to read and reply.'}</p></div>}
      </section>
    </div>
    <p className="message-safety-note">Messages and voice notes are not monitored for emergencies. If you may be experiencing an emergency, seek emergency medical care immediately. Do not use this messaging feature for urgent care.</p>
  </section>
}

type Call = { id: number; conversation: number; status: 'ringing'|'active'|'declined'|'ended'|'missed'; incoming: boolean; peer_name: string }
type CallSignal = { id: number; kind: 'offer'|'answer'|'ice'; payload: RTCSessionDescriptionInit|RTCIceCandidateInit }

function VoiceCallControls({ conversationId }: { conversationId: number | null }) {
  const [call, setCall] = useState<Call | null>(null)
  const [callError, setCallError] = useState('')
  const [muted, setMuted] = useState(false)
  const audioRef = useRef<HTMLAudioElement>(null)
  const peerRef = useRef<RTCPeerConnection | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const signalCursorRef = useRef(0)
  const handledSignalsRef = useRef(new Set<number>())
  const callRef = useRef<Call | null>(null)
  callRef.current = call

  async function sendSignal(callId: number, kind: CallSignal['kind'], payload: RTCSessionDescriptionInit|RTCIceCandidateInit) {
    await api(`/communications/calls/${callId}/signals/`, { method: 'POST', body: JSON.stringify({ kind, payload }) })
  }

  async function prepareAudio(callId: number, isCaller: boolean) {
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) throw new Error('Live calls need microphone access in a supported browser over HTTPS or localhost.')
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    streamRef.current = stream
    const iceServers = await api<RTCIceServer[]>('/communications/calls/ice-servers/')
    const peer = new RTCPeerConnection({ iceServers })
    peerRef.current = peer
    stream.getTracks().forEach((track) => peer.addTrack(track, stream))
    peer.ontrack = (event) => {
      if (audioRef.current) {
        audioRef.current.srcObject = event.streams[0]
        void audioRef.current.play().catch(() => setCallError('Tap the call audio player if sound does not start automatically.'))
      }
    }
    peer.onicecandidate = (event) => {
      if (event.candidate) void sendSignal(callId, 'ice', event.candidate.toJSON()).catch(() => setCallError('Call connection was interrupted.'))
    }
    if (isCaller) {
      const offer = await peer.createOffer()
      await peer.setLocalDescription(offer)
      await sendSignal(callId, 'offer', peer.localDescription!.toJSON())
    }
  }

  async function startCall() {
    if (!conversationId || call) return
    setCallError('')
    let started: Call | null = null
    try {
      started = await api<Call>('/communications/calls/', { method: 'POST', body: JSON.stringify({ conversation: conversationId }) })
      setCall(started)
      await prepareAudio(started.id, true)
    } catch (reason) {
      setCallError(reason instanceof Error ? reason.message : 'Could not start the call.')
      if (started) await api(`/communications/calls/${started.id}/`, { method: 'POST', body: JSON.stringify({ action: 'end' }) }).catch(() => undefined)
      peerRef.current?.close(); peerRef.current = null
      streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null
      setCall(null)
    }
  }

  async function finishCall(action: 'decline'|'end') {
    const current = callRef.current
    if (!current) return
    try { await api(`/communications/calls/${current.id}/`, { method: 'POST', body: JSON.stringify({ action }) }) }
    catch (reason) { setCallError(reason instanceof Error ? reason.message : 'Unable to close the call.') }
    peerRef.current?.close()
    peerRef.current = null
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (audioRef.current) audioRef.current.srcObject = null
    setCall(null)
  }

  async function answerCall() {
    if (!call) return
    try {
      await api(`/communications/calls/${call.id}/`, { method: 'POST', body: JSON.stringify({ action: 'answer' }) })
      await prepareAudio(call.id, false)
      setCall({ ...call, status: 'active' })
      setCallError('')
    } catch (reason) {
      setCallError(reason instanceof Error ? reason.message : 'Unable to answer the call.')
      await finishCall('decline')
    }
  }

  useEffect(() => {
    let stopped = false
    const pollCalls = async () => {
      try {
        const rows = await api<Call[]>('/communications/calls/')
        if (stopped) return
        const existing = callRef.current
        if (existing) {
          const current = await api<Call>(`/communications/calls/${existing.id}/`)
          if (current.status !== 'active' && current.status !== 'ringing') {
            peerRef.current?.close(); peerRef.current = null
            streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null
            if (audioRef.current) audioRef.current.srcObject = null
            setCall(null)
          } else setCall(current)
        } else {
          const incoming = rows.find((item) => item.incoming)
          if (incoming) setCall(incoming)
        }
      } catch { /* transient network failures are retried on the next poll */ }
    }
    void pollCalls()
    const timer = window.setInterval(() => void pollCalls(), 2000)
    return () => { stopped = true; window.clearInterval(timer) }
  }, [])

  useEffect(() => {
    if (!call || call.status === 'declined' || call.status === 'ended' || call.status === 'missed') return
    let stopped = false
    const pollSignals = async () => {
      try {
        const result = await api<{ status: Call['status']; signals: CallSignal[] }>(`/communications/calls/${call.id}/signals/?after=${signalCursorRef.current}`)
        if (stopped) return
        if (result.status !== 'active' && result.status !== 'ringing') { await finishCall('end'); return }
        for (const signal of result.signals) {
          signalCursorRef.current = Math.max(signalCursorRef.current, signal.id)
          if (handledSignalsRef.current.has(signal.id)) continue
          handledSignalsRef.current.add(signal.id)
          const peer = peerRef.current
          if (!peer) continue
          if (signal.kind === 'offer' && call.incoming && !peer.remoteDescription) {
            await peer.setRemoteDescription(signal.payload as RTCSessionDescriptionInit)
            const answer = await peer.createAnswer()
            await peer.setLocalDescription(answer)
            await sendSignal(call.id, 'answer', peer.localDescription!.toJSON())
          } else if (signal.kind === 'answer' && !call.incoming && !peer.remoteDescription) {
            await peer.setRemoteDescription(signal.payload as RTCSessionDescriptionInit)
          } else if (signal.kind === 'ice') {
            await peer.addIceCandidate(signal.payload as RTCIceCandidateInit)
          }
        }
      } catch (reason) {
        if (!stopped) setCallError(reason instanceof Error ? reason.message : 'Call signaling could not connect.')
      }
    }
    const timer = window.setInterval(() => void pollSignals(), 900)
    void pollSignals()
    return () => { stopped = true; window.clearInterval(timer) }
  }, [call?.id, call?.status, call?.incoming])

  useEffect(() => () => {
    peerRef.current?.close()
    streamRef.current?.getTracks().forEach((track) => track.stop())
  }, [])

  return <section className="voice-call-controls" aria-label="Voice call">
    <audio ref={audioRef} autoPlay playsInline />
    <div><b>Private voice call</b><small>{call ? `${call.peer_name} · ${call.incoming && call.status === 'ringing' ? 'Incoming call' : call.status === 'active' ? 'Connected' : 'Calling…'}` : 'Call the person in your selected conversation.'}</small></div>
    {!call && <button type="button" className="button button-small" disabled={!conversationId} onClick={() => void startCall()}><Phone size={15}/> Call</button>}
    {call?.incoming && call.status === 'ringing' && <button type="button" className="button button-small" onClick={() => void answerCall()}><Phone size={15}/> Answer</button>}
    {call && <button type="button" className="button button-small button-outline" onClick={() => { const track = streamRef.current?.getAudioTracks()[0]; if (track) { track.enabled = !track.enabled; setMuted(!track.enabled) } }} disabled={!streamRef.current}><span aria-label={muted ? 'Unmute' : 'Mute'}>{muted ? <MicOff size={15}/> : <Mic size={15}/>}</span>{muted ? 'Unmute' : 'Mute'}</button>}
    {call && <button type="button" className="button button-small button-danger" onClick={() => void finishCall(call.incoming && call.status === 'ringing' ? 'decline' : 'end')}><PhoneOff size={15}/>{call.incoming && call.status === 'ringing' ? 'Decline' : 'Hang up'}</button>}
    {callError && <small className="voice-call-error" role="alert">{callError}</small>}
  </section>
}

function MessageMedia({ path, kind }: { path: string; kind: 'image' | 'video' }) {
  const [source, setSource] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => () => {
    if (source) URL.revokeObjectURL(source)
  }, [source])

  async function loadMedia() {
    setLoading(true)
    setError('')
    try {
      const media = await apiBlob(path)
      setSource(URL.createObjectURL(media))
    } catch (e) {
      setError(e instanceof Error ? e.message : `Unable to load ${kind}.`)
    } finally {
      setLoading(false)
    }
  }

  if (error) return <div className="voice-note-player"><small className="voice-note-error">{error}</small><button type="button" className="voice-note-play" onClick={() => void loadMedia()}>Try again</button></div>
  if (!source) return <button type="button" className="voice-note-play" disabled={loading} onClick={() => void loadMedia()}>{loading ? `Loading ${kind}…` : `Load ${kind}`}</button>
  return kind === 'image'
    ? <img className="message-image" src={source} alt="Photo shared in this conversation" loading="lazy" />
    : <video className="message-video" src={source} controls preload="metadata">Video playback is not supported by this browser.</video>
}

function VoiceNotePlayer({ path }: { path: string }) {
  const [source, setSource] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => () => {
    if (source) URL.revokeObjectURL(source)
  }, [source])

  async function loadVoiceNote() {
    setLoading(true)
    setError('')
    try {
      const audio = await apiBlob(path)
      setSource(URL.createObjectURL(audio))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load voice note.')
    } finally {
      setLoading(false)
    }
  }

  return <div className="voice-note-player">
    {source ? <audio controls preload="none" src={source}>Audio playback is not supported by this browser.</audio> : <button type="button" className="voice-note-play" disabled={loading} onClick={() => void loadVoiceNote()}>{loading ? 'Loading voice note…' : 'Load voice note'}</button>}
    {error && <small className="voice-note-error">{error}</small>}
  </div>
}
