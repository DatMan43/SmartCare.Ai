import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View, Vibration, type ScrollViewInstance, type ViewStyle } from 'react-native'
import type { ComponentType } from 'react'
import { useLocalSearchParams } from 'expo-router'
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioRecorder } from 'expo-audio'
import * as ImagePicker from 'expo-image-picker'
import * as DocumentPicker from 'expo-document-picker'
import { VideoView, useVideoPlayer } from 'expo-video'
import type { RTCPeerConnection as PeerConnection } from 'react-native-webrtc'
import { AppScreen, colors, Notice, PageHeading, PrimaryButton, SectionCard, TextAction } from '../../components/ui'
import { api, API_ROOT } from '../../lib/api'
import { useSession } from '../../lib/session'
import { INCOMING_CALL_TONE } from '../../lib/ringtone'
import { useRefreshOnFocus } from '../../lib/useRefreshOnFocus'

type Doctor = { id: number; name: string; specialization: string }
type Message = { id: number; sender: number; sender_name: string; body: string; created_at: string; audio_url: string | null; image_url: string | null; video_url: string | null; delivery_status: 'sent' | 'delivered' | 'read' | 'received' }
type Conversation = { id: number; doctor_id: number; doctor_name: string; patient_name: string; messages: Message[] }
type VoiceCall = { id: number; conversation: number; kind: 'audio'|'video'; status: 'ringing'|'active'|'declined'|'ended'|'missed'; incoming: boolean; peer_name: string }
type CallSignal = { id: number; kind: 'offer'|'answer'|'ice'; payload: Record<string, unknown> }

export default function MessagesScreen() {
  const params = useLocalSearchParams<{ doctorId?: string }>()
  const { token, user } = useSession()
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [doctorId, setDoctorId] = useState<number | null>(null)
  const [activeId, setActiveId] = useState<number | null>(null)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [recording, setRecording] = useState(false)
  const [voicePreviewUri, setVoicePreviewUri] = useState<string | null>(null)
  const [voicePreviewPlaying, setVoicePreviewPlaying] = useState(false)
  const [call, setCall] = useState<VoiceCall | null>(null)
  const [callState, setCallState] = useState('')
  const [muted, setMuted] = useState(false)
  const [localVideoUrl, setLocalVideoUrl] = useState('')
  const [remoteVideoUrl, setRemoteVideoUrl] = useState('')
  const [RtcView, setRtcView] = useState<ComponentType<{ streamURL: string; style?: ViewStyle; objectFit?: 'cover'; mirror?: boolean }> | null>(null)
  const [peerReady, setPeerReady] = useState(false)
  const autoStartedDoctor = useRef<number | null>(null)
  const callRef = useRef<VoiceCall | null>(null)
  const peerRef = useRef<PeerConnection | null>(null)
  const localStreamRef = useRef<Awaited<ReturnType<typeof import('react-native-webrtc').mediaDevices.getUserMedia>> | null>(null)
  const signalCursorRef = useRef(0)
  const incomingAlertRef = useRef<number | null>(null)
  const pendingIceRef = useRef<Record<string, unknown>[]>([])
  const messagesScrollRef = useRef<ScrollViewInstance | null>(null)
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY)
  const voicePreviewPlayer = useAudioPlayer(voicePreviewUri)
  const ringtone = useAudioPlayer(INCOMING_CALL_TONE)
  const isPatient = user?.role === 'patient'
  const active = useMemo(() => conversations.find((item) => item.id === activeId) ?? null, [activeId, conversations])
  useEffect(() => { callRef.current = call }, [call])

  useEffect(() => {
    const ringing = Boolean(call?.incoming && call.status === 'ringing')
    if (ringing) {
      void setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false })
      ringtone.loop = true
      ringtone.play()
      Vibration.vibrate([0, 500, 300], true)
    } else {
      ringtone.pause()
      void ringtone.seekTo(0)
      Vibration.cancel()
    }
    return () => {
      ringtone.pause()
      Vibration.cancel()
    }
  }, [call?.incoming, call?.status, ringtone])

  const load = useCallback(async () => {
    if (!token) return
    try {
      const threads = await api<Conversation[]>('communications/conversations/', { token })
      setConversations(threads)
      setActiveId((current) => current && threads.some((thread) => thread.id === current) ? current : null)
      if (isPatient) setDoctors(await api<Doctor[]>('doctors/'))
      setError('')
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to load conversations.') }
    finally { setLoading(false) }
  }, [isPatient, token])

  useEffect(() => {
    const initial = setTimeout(() => { void load() }, 0)
    const timer = setInterval(() => { void load() }, 15000)
    return () => { clearTimeout(initial); clearInterval(timer) }
  }, [load])
  useRefreshOnFocus(load)

  useEffect(() => {
    if (!token || !activeId) return
    void api(`communications/conversations/${activeId}/read/`, { method: 'POST', token }).catch(() => undefined)
  }, [activeId, active?.messages.length, token])

  const startConversation = useCallback(async (selectedDoctorId = doctorId) => {
    if (!token || !selectedDoctorId) return
    setBusy(true); setError('')
    try {
      const result = await api<Conversation>('communications/conversations/', { method: 'POST', token, body: { doctor: selectedDoctorId } })
      setActiveId(result.id)
      await load()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to start this conversation.') }
    finally { setBusy(false) }
  }, [doctorId, load, token])

  useEffect(() => {
    const requestedId = Number(params.doctorId)
    if (!isPatient || !Number.isInteger(requestedId) || requestedId < 1 || !doctors.some((doctor) => doctor.id === requestedId) || autoStartedDoctor.current === requestedId) return
    autoStartedDoctor.current = requestedId
    setDoctorId(requestedId)
    void startConversation(requestedId)
  }, [doctors, isPatient, params.doctorId, startConversation])

  async function send() {
    if (!token || !active || !draft.trim()) return
    const body = draft.trim()
    setBusy(true); setError(''); setDraft('')
    try {
      await api<Message>(`communications/conversations/${active.id}/messages/`, { method: 'POST', token, body: { body } })
      await load()
    } catch (reason) { setDraft(body); setError(reason instanceof Error ? reason.message : 'Unable to send this message.') }
    finally { setBusy(false) }
  }

  async function sendAttachment(asset: ImagePicker.ImagePickerAsset) {
    if (!token || !active) return
    const isVideo = asset.type === 'video' || asset.mimeType?.startsWith('video/')
    const mimeType = asset.mimeType || (isVideo ? 'video/mp4' : 'image/jpeg')
    const extension = mimeType.split('/')[1]?.replace('quicktime', 'mov') || (isVideo ? 'mp4' : 'jpg')
    const data = new FormData()
    data.append(isVideo ? 'video' : 'image', { uri: asset.uri, name: asset.fileName || `smartcare-${Date.now()}.${extension}`, type: mimeType } as unknown as Blob)
    setBusy(true); setError('')
    try {
      await api<Message>(`communications/conversations/${active.id}/messages/`, { method: 'POST', token, body: data })
      await load()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not send this attachment.') }
    finally { setBusy(false) }
  }

  async function chooseAttachment() {
    if (busy) return
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (!permission.granted) { setError('Allow photo library access to attach a photo or video.'); return }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.85, videoMaxDuration: 60 })
      if (!result.canceled && result.assets[0]) await sendAttachment(result.assets[0])
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not open your photos and videos.') }
  }

  async function captureAttachment(kind: 'photo' | 'video') {
    if (busy) return
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync()
      if (!permission.granted) { setError('Allow camera access to take a photo or record a video.'); return }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: kind === 'photo' ? ['images'] : ['videos'],
        cameraType: ImagePicker.CameraType.back,
        quality: 0.85,
        videoMaxDuration: 60,
      })
      if (!result.canceled && result.assets[0]) await sendAttachment(result.assets[0])
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not open the camera.') }
  }

  function openAttachmentMenu() {
    Alert.alert('Add to message', 'Choose what you want to share.', [
      { text: 'Take photo', onPress: () => { void captureAttachment('photo') } },
      { text: 'Record video', onPress: () => { void captureAttachment('video') } },
      { text: 'Choose from photos/videos', onPress: () => { void chooseAttachment() } },
      { text: 'Choose voice note from file', onPress: () => { void chooseVoiceFile() } },
      { text: 'Cancel', style: 'cancel' },
    ])
  }

  async function startVoiceNote() {
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync()
      if (!permission.granted) { setError('Allow microphone access to record a voice note.'); return }
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true })
      await recorder.prepareToRecordAsync()
      recorder.record()
      setRecording(true); setError('')
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not start recording.') }
  }

  async function stopVoiceNoteForPreview() {
    setBusy(true); setError('')
    try {
      await recorder.stop()
      setRecording(false)
      const uri = recorder.uri
      if (!uri) throw new Error('The recording could not be saved. Please try again.')
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false })
      setVoicePreviewUri(uri)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not send the voice note.') }
    finally { setRecording(false); setBusy(false) }
  }

  async function sendVoiceUri(uri: string, name: string, type: string) {
    if (!token || !active) return
    setBusy(true); setError('')
    try {
      const data = new FormData()
      data.append('audio', { uri, name, type } as unknown as Blob)
      await api<Message>(`communications/conversations/${active.id}/messages/`, { method: 'POST', token, body: data })
      voicePreviewPlayer.pause()
      setVoicePreviewUri(null)
      setVoicePreviewPlaying(false)
      await load()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not send the voice note.') }
    finally { setBusy(false) }
  }

  async function sendVoiceNote() {
    if (!voicePreviewUri) return
    await sendVoiceUri(voicePreviewUri, `smartcare-voice-${Date.now()}.m4a`, 'audio/mp4')
  }

  async function chooseVoiceFile() {
    if (busy) return
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true })
      if (result.canceled || !result.assets[0]) return
      const file = result.assets[0]
      await sendVoiceUri(file.uri, file.name || `smartcare-voice-${Date.now()}`, file.mimeType || 'audio/mpeg')
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not choose an audio file.') }
  }

  function cancelVoiceNote() {
    voicePreviewPlayer.pause()
    setVoicePreviewUri(null)
    setVoicePreviewPlaying(false)
  }

  const sendCallSignal = useCallback(async (callId: number, kind: CallSignal['kind'], payload: Record<string, unknown>) => {
    if (!token) return
    await api(`communications/calls/${callId}/signals/`, { method: 'POST', token, body: { kind, payload } })
  }, [token])

  async function prepareCall(callId: number, caller: boolean, kind: 'audio'|'video' = 'audio') {
    if (!token) throw new Error('Sign in again before starting a call.')
    if (Platform.OS === 'web') throw new Error('Live calls are available in the installed iOS or Android app, not the web build.')
    const iceServers = await api<{ urls: string|string[]; username?: string; credential?: string }[]>('communications/calls/ice-servers/', { token })
    const { mediaDevices, RTCPeerConnection, RTCView } = await import('react-native-webrtc')
    setRtcView(() => RTCView as ComponentType<{ streamURL: string; style?: ViewStyle; objectFit?: 'cover'; mirror?: boolean }>)
    const stream = await mediaDevices.getUserMedia({ audio: true, video: kind === 'video' ? { facingMode: 'user' } : false })
    localStreamRef.current = stream
    if (kind === 'video') setLocalVideoUrl(stream.toURL())
    const peer = new RTCPeerConnection({ iceServers })
    peerRef.current = peer
    setPeerReady(true)
    stream.getAudioTracks().forEach((track) => peer.addTrack(track, stream))
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'connected') setCallState('Connected')
      if (peer.connectionState === 'failed') setError('The local call could not connect. Confirm both devices are on the same Wi-Fi and that the custom SmartCare build is installed.')
    }
    peer.ontrack = (event) => {
      setCallState('Connected')
      const incomingStream = (event as unknown as { streams?: { toURL: () => string }[] }).streams?.[0]
      if (incomingStream && kind === 'video') setRemoteVideoUrl(incomingStream.toURL())
    }
    peer.onicecandidate = (event) => {
      const candidate = (event as unknown as { candidate: { toJSON: () => Record<string, unknown> } | null }).candidate
      if (candidate) void sendCallSignal(callId, 'ice', candidate.toJSON()).catch(() => setError('Call connection was interrupted.'))
    }
    if (caller) {
      setCallState('Calling…')
      const offer = await peer.createOffer()
      await peer.setLocalDescription(offer)
      await sendCallSignal(callId, 'offer', peer.localDescription!.toJSON() as unknown as Record<string, unknown>)
    } else setCallState('Connecting…')
  }

  function releaseCall() {
    peerRef.current?.close()
    peerRef.current = null
    setPeerReady(false)
    localStreamRef.current?.getTracks().forEach((track) => track.stop())
    localStreamRef.current = null
    setLocalVideoUrl('')
    setRemoteVideoUrl('')
    pendingIceRef.current = []
    signalCursorRef.current = 0
    setCall(null)
    setCallState('')
    setMuted(false)
  }

  async function callSelectedUser(kind: 'audio'|'video') {
    if (!token || !active || call) return
    setError('')
    let started: VoiceCall | null = null
    try {
      started = await api<VoiceCall>('communications/calls/', { method: 'POST', token, body: { conversation: active.id, kind } })
      setCall(started)
      await prepareCall(started.id, true, kind)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not start the call.')
      if (started) await api(`communications/calls/${started.id}/`, { method: 'POST', token, body: { action: 'end' } }).catch(() => undefined)
      releaseCall()
    }
  }

  async function answerCall() {
    if (!token || !call) return
    try {
      await api(`communications/calls/${call.id}/`, { method: 'POST', token, body: { action: 'answer' } })
      await prepareCall(call.id, false, call.kind || 'audio')
      setCall({ ...call, status: 'active' })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not answer the call.')
      await api(`communications/calls/${call.id}/`, { method: 'POST', token, body: { action: 'end' } }).catch(() => undefined)
      releaseCall()
    }
  }

  async function endCall() {
    const current = callRef.current
    if (!token || !current) return
    const action = current.incoming && current.status === 'ringing' ? 'decline' : 'end'
    await api(`communications/calls/${current.id}/`, { method: 'POST', token, body: { action } }).catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not end the call.'))
    releaseCall()
  }

  useEffect(() => {
    if (!token) return
    let stopped = false
    const pollCalls = async () => {
      try {
        const activeCalls = await api<VoiceCall[]>('communications/calls/', { token })
        if (stopped) return
        const current = callRef.current
        if (current) {
          const updated = await api<VoiceCall>(`communications/calls/${current.id}/`, { token })
          if (updated.status === 'ringing' || updated.status === 'active') setCall(updated)
          else releaseCall()
        } else {
          const incoming = activeCalls.find((item) => item.incoming)
          if (incoming) {
            setCall(incoming)
            setCallState('Incoming call')
            if (incomingAlertRef.current !== incoming.id) {
              incomingAlertRef.current = incoming.id
              Alert.alert(
                `${incoming.kind === 'video' ? 'Video' : 'Voice'} call`,
                `${incoming.peer_name} is calling you.`,
                [
                  { text: 'Decline', style: 'destructive', onPress: () => { void endCall() } },
                  { text: 'Answer', onPress: () => { void answerCall() } },
                ],
              )
            }
          }
        }
      } catch { /* Retry on the next poll. */ }
    }
    void pollCalls()
    const timer = setInterval(() => { void pollCalls() }, 2000)
    return () => { stopped = true; clearInterval(timer) }
  }, [token])

  const currentCallId = call?.id ?? null
  const currentCallStatus = call?.status
  const currentCallIncoming = call?.incoming
  useEffect(() => {
    if (!token || !currentCallId || !peerReady || (currentCallIncoming && currentCallStatus === 'ringing')) return
    let stopped = false
    const pollSignals = async () => {
      try {
        const result = await api<{ status: VoiceCall['status']; signals: CallSignal[] }>(`communications/calls/${currentCallId}/signals/?after=${signalCursorRef.current}`, { token })
        if (stopped) return
        if (result.status !== 'active' && result.status !== 'ringing') { releaseCall(); return }
        for (const signal of result.signals) {
          signalCursorRef.current = Math.max(signalCursorRef.current, signal.id)
          const peer = peerRef.current
          if (!peer) return
          if (signal.kind === 'offer' && currentCallIncoming && !peer.remoteDescription) {
            await peer.setRemoteDescription(signal.payload as never)
            for (const candidate of pendingIceRef.current) await peer.addIceCandidate(candidate as never)
            pendingIceRef.current = []
            const answer = await peer.createAnswer()
            await peer.setLocalDescription(answer)
            await sendCallSignal(currentCallId, 'answer', peer.localDescription!.toJSON() as unknown as Record<string, unknown>)
          } else if (signal.kind === 'answer' && !currentCallIncoming && !peer.remoteDescription) {
            await peer.setRemoteDescription(signal.payload as never)
            for (const candidate of pendingIceRef.current) await peer.addIceCandidate(candidate as never)
            pendingIceRef.current = []
          } else if (signal.kind === 'ice') {
            if (peer.remoteDescription) await peer.addIceCandidate(signal.payload as never)
            else pendingIceRef.current.push(signal.payload)
          }
        }
      } catch (reason) { if (!stopped) setError(reason instanceof Error ? reason.message : 'Call signaling could not connect.') }
    }
    void pollSignals()
    const timer = setInterval(() => { void pollSignals() }, 900)
    return () => { stopped = true; clearInterval(timer) }
  }, [token, currentCallId, currentCallStatus, currentCallIncoming, peerReady, sendCallSignal])

  useEffect(() => () => {
    peerRef.current?.close()
    localStreamRef.current?.getTracks().forEach((track) => track.stop())
  }, [])

  if (!user || !['patient', 'doctor'].includes(user.role)) return <AppScreen><PageHeading title="Messages unavailable" subtitle="Private care messages are for patient and doctor accounts." /></AppScreen>

  const peerName = active ? (isPatient ? active.doctor_name : active.patient_name) : ''
  const videoActive = call?.kind === 'video'
  return <AppScreen scroll={false}>
    <View style={{ flex: 1, backgroundColor: '#f4f7f6' }}>
      <View style={{ backgroundColor: colors.teal, minHeight: 62, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {active ? <Pressable accessibilityRole="button" accessibilityLabel="Back to chats" hitSlop={12} onPress={() => setActiveId(null)}><Text style={{ color: colors.white, fontSize: 27 }}>‹</Text></Pressable> : null}
        <View style={{ flex: 1 }}><Text style={{ color: colors.white, fontSize: 18, fontWeight: '800' }}>{active ? peerName : 'Messages'}</Text><Text style={{ color: '#d8eeeb', fontSize: 12 }}>{active ? 'Private care conversation' : 'Secure conversations with your care team'}</Text></View>
        {active && !call ? <>
          <Pressable accessibilityRole="button" accessibilityLabel={`Start audio call with ${peerName}`} accessibilityHint="Starts a voice call." onPress={() => { void callSelectedUser('audio') }} style={actionCircle}><Text accessible={false} style={{ fontSize: 19 }}>📞</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Start video call with ${peerName}`} accessibilityHint="Starts a video call." onPress={() => { void callSelectedUser('video') }} style={actionCircle}><Text accessible={false} style={{ fontSize: 19 }}>📹</Text></Pressable>
        </> : null}
      </View>
      {error ? <View style={{ paddingHorizontal: 14, paddingTop: 8 }}><Notice text={error} danger /></View> : null}
      {call ? <View style={{ backgroundColor: '#173b37', padding: 12, gap: 10 }}>
        {videoActive ? <View accessible accessibilityRole="image" accessibilityLabel={`Video call with ${call.peer_name}${remoteVideoUrl ? ', remote video connected' : ', waiting for remote video'}`} style={{ height: 230, borderRadius: 18, overflow: 'hidden', backgroundColor: '#0c2421', flexDirection: 'row' }}>
          {remoteVideoUrl && RtcView ? <RtcView streamURL={remoteVideoUrl} style={{ flex: 1 }} objectFit="cover" /> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: 'white' }}>{callState || 'Waiting for video…'}</Text></View>}
          {localVideoUrl && RtcView ? <RtcView streamURL={localVideoUrl} style={{ position: 'absolute', right: 10, top: 10, width: 90, height: 130, borderRadius: 12 }} objectFit="cover" mirror /> : null}
        </View> : null}
        <Text accessibilityRole="text" accessibilityLiveRegion="polite" style={{ color: colors.white, fontWeight: '700', textAlign: 'center' }}>{call.kind === 'video' ? 'Video call' : 'Voice call'} · {call.peer_name} · {callState || (call.status === 'active' ? 'Connected' : 'Ringing')}</Text>
        {call.incoming && call.status === 'ringing' ? <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18 }}><TextAction title="Answer" accessibilityHint={`Answer the incoming call from ${call.peer_name}.`} onPress={() => { void answerCall() }} /><TextAction title="Decline" accessibilityHint={`Decline the incoming call from ${call.peer_name}.`} onPress={() => { void endCall() }} /></View> : <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 28 }}><TextAction title={muted ? 'Unmute' : 'Mute'} accessibilityState={{ selected: muted }} accessibilityHint={muted ? 'Turn your microphone back on.' : 'Mute your microphone.'} onPress={() => { const track = localStreamRef.current?.getAudioTracks()[0]; if (track) { track.enabled = !track.enabled; setMuted(!track.enabled) } }} /><TextAction title="End call" accessibilityHint={`End the call with ${call.peer_name}.`} onPress={() => { void endCall() }} /></View>}
      </View> : null}
      {active ? <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        <ScrollView ref={messagesScrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 14, gap: 8, flexGrow: 1 }} keyboardShouldPersistTaps="handled" accessibilityLabel={`Conversation with ${peerName}`} accessibilityLiveRegion="polite" onContentSizeChange={() => messagesScrollRef.current?.scrollToEnd({ animated: true })}>
          {active.messages.length === 0 ? <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 25 }}><Text style={{ color: colors.muted, textAlign: 'center' }}>This is a private conversation. Share non-urgent questions with your care team.</Text></View> : null}
          {active.messages.map((message) => <View key={message.id} style={{ alignSelf: message.sender === user.id ? 'flex-end' : 'flex-start', maxWidth: '88%', padding: 10, backgroundColor: message.sender === user.id ? '#d9f4e8' : colors.white, borderRadius: 16, borderBottomRightRadius: message.sender === user.id ? 5 : 16, borderBottomLeftRadius: message.sender === user.id ? 16 : 5, elevation: 1 }}>
            {message.body ? <Text style={{ color: colors.ink, fontSize: 15, lineHeight: 21 }}>{message.body}</Text> : null}
            {message.audio_url ? <VoiceNote path={message.audio_url} token={token} /> : null}
            {message.image_url ? <PrivateImage path={message.image_url} token={token} /> : null}
            {message.video_url ? <PrivateVideo path={message.video_url} token={token} /> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5 }}><Text style={{ color: colors.muted, fontSize: 10 }}>{message.sender === user.id ? 'You' : message.sender_name} · {new Date(message.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text>{message.sender === user.id ? <Text accessibilityLabel={message.delivery_status === 'read' ? 'Read' : message.delivery_status === 'delivered' ? 'Delivered' : 'Sent'} style={{ color: message.delivery_status === 'read' ? '#1b9bd1' : colors.muted, fontSize: 13, fontWeight: '800' }}>{message.delivery_status === 'sent' ? '✓' : '✓✓'}</Text> : null}</View>
          </View>)}
        </ScrollView>
        {voicePreviewUri ? <View style={{ marginHorizontal: 10, marginBottom: 6, padding: 10, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ flex: 1, color: colors.ink, fontWeight: '700' }}>Voice note ready</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={voicePreviewPlaying ? 'Pause voice note preview' : 'Listen to voice note preview'} onPress={() => { if (voicePreviewPlaying) voicePreviewPlayer.pause(); else voicePreviewPlayer.play(); setVoicePreviewPlaying(!voicePreviewPlaying) }} style={smallAction}><Text style={{ color: colors.teal, fontWeight: '800' }}>{voicePreviewPlaying ? 'Pause' : 'Listen'}</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel voice note" onPress={cancelVoiceNote} style={smallAction}><Text style={{ color: '#a53d3d', fontWeight: '800' }}>Cancel</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Send voice note" disabled={busy} onPress={() => { void sendVoiceNote() }} style={[smallAction, { backgroundColor: colors.teal }]}><Text style={{ color: colors.white, fontWeight: '800' }}>Send</Text></Pressable>
        </View> : null}
        <View style={{ padding: 10, paddingBottom: 14, flexDirection: 'row', alignItems: 'flex-end', gap: 7, backgroundColor: '#f4f7f6' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Open camera and attachment options" disabled={busy || recording} onPress={openAttachmentMenu} style={composerAction}><Text style={{ color: colors.teal, fontSize: 22 }}>📎</Text></Pressable>
          <TextInput accessibilityLabel="Message text" placeholder="Message your care team" placeholderTextColor={colors.muted} value={draft} onChangeText={setDraft} maxLength={5000} multiline style={{ flex: 1, maxHeight: 110, minHeight: 46, backgroundColor: colors.white, borderRadius: 23, borderColor: colors.line, borderWidth: 1, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10, color: colors.ink, fontSize: 16 }} />
          {draft.trim() ? <Pressable accessibilityRole="button" accessibilityLabel="Send message" disabled={busy} onPress={() => { void send() }} style={[composerAction, { backgroundColor: colors.teal }]}><Text style={{ color: colors.white, fontSize: 19 }}>➤</Text></Pressable> : <Pressable accessibilityRole="button" accessibilityLabel={recording ? 'Stop recording voice note' : 'Record voice note'} disabled={busy || Boolean(voicePreviewUri)} onPress={() => { void (recording ? stopVoiceNoteForPreview() : startVoiceNote()) }} style={[composerAction, recording && { backgroundColor: '#a53d3d' }]}><Text style={{ color: recording ? colors.white : colors.teal, fontSize: 20 }}>{recording ? '■' : '🎙'}</Text></Pressable>}
        </View>
        <Text style={{ color: colors.muted, fontSize: 10, textAlign: 'center', paddingBottom: 4 }}>For emergencies, contact emergency services or go to the nearest facility.</Text>
      </KeyboardAvoidingView> : <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        {isPatient ? <View style={{ padding: 14, backgroundColor: colors.white, borderRadius: 16, gap: 10 }}><Text style={{ color: colors.ink, fontWeight: '800' }}>Start a conversation</Text>{doctors.length === 0 ? <Text style={{ color: colors.muted }}>No verified doctors are currently listed.</Text> : <><ScrollView horizontal accessibilityRole="radiogroup" accessibilityLabel="Choose a doctor" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{doctors.map((doctor) => <Pressable key={doctor.id} onPress={() => setDoctorId(doctor.id)} accessibilityRole="radio" accessibilityState={{ checked: doctorId === doctor.id }} style={{ minHeight: 48, justifyContent: 'center', padding: 10, backgroundColor: doctorId === doctor.id ? colors.teal : colors.softTeal, borderRadius: 12 }}><Text style={{ color: doctorId === doctor.id ? colors.white : colors.ink, fontWeight: '700' }}>{doctor.name} · {doctor.specialization}</Text></Pressable>)}</ScrollView><PrimaryButton title="Start conversation" onPress={() => { void startConversation() }} busy={busy} disabled={!doctorId} /></>}</View> : null}
        {loading ? <ActivityIndicator accessibilityLabel="Loading conversations" color={colors.teal} /> : conversations.length === 0 ? <SectionCard title="No conversations yet" detail={isPatient ? 'Choose a verified doctor above to start messaging.' : 'Patient conversations will appear here when started.'} icon="✉" /> : conversations.map((thread) => {
          const last = thread.messages.at(-1)
          const label = isPatient ? thread.doctor_name : thread.patient_name
          const preview = last?.body || (last?.image_url ? 'Photo' : last?.video_url ? 'Video' : last?.audio_url ? 'Voice note' : 'Start a conversation')
          return <Pressable key={thread.id} accessibilityRole="button" accessibilityLabel={`Open conversation with ${label}. ${preview}${last ? `. Last message ${new Date(last.created_at).toLocaleDateString()}` : ''}`} onPress={() => setActiveId(thread.id)} style={{ minHeight: 74, padding: 12, borderBottomWidth: 1, borderBottomColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 12 }}><View accessible={false} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.softTeal, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.teal, fontWeight: '800', fontSize: 19 }}>{label.slice(0, 1).toUpperCase()}</Text></View><View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontWeight: '800', fontSize: 16 }}>{label}</Text><Text numberOfLines={1} style={{ color: colors.muted, marginTop: 4 }}>{preview}</Text></View><Text style={{ color: colors.muted, fontSize: 11 }}>{last ? new Date(last.created_at).toLocaleDateString() : ''}</Text></Pressable>
        })}
        <Notice text="Messages and attachments are private to the patient and assigned doctor. For local calls, keep both devices on the same Wi-Fi and keep SmartCare open. TURN is only needed for restrictive or remote networks." />
      </ScrollView>}
    </View>
  </AppScreen>
}

function PrivateImage({ path, token }: { path: string; token: string | null }) {
  return <Image accessibilityLabel="Private photo attachment" source={{ uri: `${API_ROOT}/${path.replace(/^\/+/, '')}`, headers: token ? { Authorization: `Token ${token}` } : {} }} resizeMode="cover" style={{ width: 230, height: 190, borderRadius: 10 }} />
}

function PrivateVideo({ path, token }: { path: string; token: string | null }) {
  const player = useVideoPlayer({ uri: `${API_ROOT}/${path.replace(/^\/+/, '')}`, headers: token ? { Authorization: `Token ${token}` } : {} })
  return <VideoView player={player} nativeControls accessibilityLabel="Private video attachment" style={{ width: 230, height: 180, borderRadius: 10 }} />
}

const actionCircle = { width: 44, height: 44, borderRadius: 22, backgroundColor: '#ffffff', alignItems: 'center' as const, justifyContent: 'center' as const }
const composerAction = { width: 46, height: 46, borderRadius: 23, backgroundColor: '#ffffff', alignItems: 'center' as const, justifyContent: 'center' as const }
const smallAction = { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 12, backgroundColor: '#edf6f3' }

function VoiceNote({ path, token }: { path: string; token: string | null }) {
  const player = useAudioPlayer({ uri: `${API_ROOT}/${path.replace(/^\/+/, '')}`, headers: token ? { Authorization: `Token ${token}` } : {} })
  const [playing, setPlaying] = useState(false)
  return <TextAction title={playing ? 'Pause voice note' : 'Play voice note'} onPress={() => { if (playing) player.pause(); else player.play(); setPlaying(!playing) }} />
}
