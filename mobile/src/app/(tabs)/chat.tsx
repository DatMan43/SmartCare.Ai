import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { AppScreen, colors, FormField, Notice, PageHeading, PrimaryButton, TextAction, WhatsAppEmergencyAction } from '../../components/ui'
import { api } from '../../lib/api'
import { useSession } from '../../lib/session'

type ChatMessage = { id: number; sender: 'user' | 'assistant'; message: string; timestamp: string }
type ChatSession = { id: number; messages: ChatMessage[]; created_at: string }

export default function SmartCareChatScreen() {
  const { token, user } = useSession()
  const [sessions, setSessions] = useState<ChatSession[]>([])
  const [current, setCurrent] = useState<number | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    if (!token) return
    try {
      const items = await api<ChatSession[]>('chat/sessions/', { token })
      if (items.length) {
        const session = items.find((item) => item.id === current) ?? items[0]
        setSessions(items)
        setCurrent(session.id); setMessages(session.messages)
      } else {
        const session = await api<ChatSession>('chat/sessions/', { method: 'POST', token, body: {} })
        setSessions([session]); setCurrent(session.id); setMessages([])
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to load your chat.') }
    finally { setLoading(false) }
  }, [current, token])

  useEffect(() => { void load() }, [load])

  async function newChat() {
    if (!token) return
    setBusy(true); setError('')
    try {
      const session = await api<ChatSession>('chat/sessions/', { method: 'POST', token, body: {} })
      setSessions((previous) => [session, ...previous]); setCurrent(session.id); setMessages([])
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not start a new chat.') }
    finally { setBusy(false) }
  }

  async function send() {
    if (!token || !current || !draft.trim()) return
    const text = draft.trim(); setDraft(''); setError(''); setBusy(true)
    setMessages((previous) => [...previous, { id: Date.now(), sender: 'user', message: text, timestamp: new Date().toISOString() }])
    try {
      const result = await api<{ message: ChatMessage }>(`chat/sessions/${current}/messages/`, { method: 'POST', token, body: { message: text } })
      setMessages((previous) => [...previous, result.message])
    } catch (reason) {
      setDraft(text)
      setError(reason instanceof Error ? reason.message : 'Could not send your message.')
      await load()
    } finally { setBusy(false) }
  }

  if (user?.role !== 'patient') return <AppScreen><PageHeading title="SmartCare chat" subtitle="This assistant is available to patient accounts." /></AppScreen>

  return <AppScreen>
    <PageHeading title="Chat with SmartCare" subtitle="Get preliminary health information. This assistant is not a doctor and cannot diagnose you." />
    <Notice text="When OpenAI is configured, your chat messages are sent from the SmartCare server to OpenAI to generate replies. Avoid including your name, phone number, or other identifying details." />
    <TextAction title="Start a new conversation" onPress={() => { void newChat() }} />
    {sessions.length > 1 && <ScrollView horizontal accessibilityRole="radiogroup" accessibilityLabel="Chat history" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{sessions.map((session) => <Pressable key={session.id} accessibilityRole="radio" accessibilityState={{ checked: current === session.id }} onPress={() => { setCurrent(session.id); setMessages(session.messages) }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 12, backgroundColor: current === session.id ? colors.teal : colors.softTeal }}><Text style={{ color: current === session.id ? colors.white : colors.ink, fontWeight: '700' }}>Chat {session.id}</Text></Pressable>)}</ScrollView>}
    {error ? <Notice text={error} danger /> : null}
    <View style={{ padding: 15, gap: 11, minHeight: 250, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 16 }}>
      {loading ? <ActivityIndicator accessibilityLabel="Loading chat messages" color={colors.teal} /> : <ScrollView accessibilityLabel="Chat messages" accessibilityLiveRegion="polite" style={{ maxHeight: 370 }} contentContainerStyle={{ gap: 10 }}>
        <View style={{ alignSelf: 'flex-start', maxWidth: '90%', padding: 12, backgroundColor: colors.canvas, borderRadius: 13 }}><Text style={{ color: colors.ink }}>Hello{user.first_name ? `, ${user.first_name}` : ''}. I can offer preliminary health information. What’s concerning you?</Text></View>
        {messages.map((message) => <View key={message.id} style={{ alignSelf: message.sender === 'user' ? 'flex-end' : 'flex-start', maxWidth: '90%', padding: 12, backgroundColor: message.sender === 'user' ? colors.softTeal : colors.canvas, borderRadius: 13 }}><Text style={{ color: colors.ink }}>{message.message}</Text><Text style={{ color: colors.muted, fontSize: 10, marginTop: 4 }}>{message.sender === 'user' ? 'You' : 'SmartCare AI'}</Text></View>)}
      </ScrollView>}
    </View>
    <FormField label="Your message" placeholder="Describe what you want to know…" value={draft} onChangeText={setDraft} multiline maxLength={5000} textAlignVertical="top" />
    {busy && <Text accessibilityRole="text" accessibilityLiveRegion="polite" style={{ color: colors.muted }}>SmartCare is preparing a response.</Text>}
    <PrimaryButton title="Send message" onPress={() => { void send() }} busy={busy} disabled={!draft.trim() || !current} />
    <Notice text="Not a medical diagnosis. For severe or emergency symptoms, seek professional care immediately." />
    <WhatsAppEmergencyAction />
  </AppScreen>
}
