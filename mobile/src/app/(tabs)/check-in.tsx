import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { AppScreen, colors, FormField, Notice, PageHeading, PrimaryButton, SectionCard, WhatsAppEmergencyAction } from '../../components/ui'
import { api } from '../../lib/api'
import { useSession } from '../../lib/session'

type Assessment = { id: number; symptoms: string[]; analysis: string; recommendation: string; emergency: boolean; referral_notice: string; severity: string; created_at: string }

export default function CheckInScreen() {
  const { token } = useSession()
  const [symptoms, setSymptoms] = useState('')
  const [duration, setDuration] = useState('Today')
  const [severity, setSeverity] = useState<'mild' | 'moderate' | 'severe'>('mild')
  const [information, setInformation] = useState('')
  const [result, setResult] = useState<Assessment | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [history, setHistory] = useState<Assessment[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)

  useEffect(() => {
    if (!token) return
    void api<Assessment[]>('assessments/', { token }).then(setHistory).catch(() => undefined).finally(() => setHistoryLoading(false))
  }, [token])

  async function submit() {
    setError(''); setResult(null)
    const items = symptoms.split(',').map((item) => item.trim()).filter(Boolean)
    if (!items.length) { setError('Add at least one symptom, separated by commas.'); return }
    setBusy(true)
    try {
      const assessment = await api<Assessment>('assessments/', { method: 'POST', token: token ?? undefined, body: { symptoms: items, duration: duration.trim(), severity, additional_information: information.trim() } })
      setResult(assessment); setHistory((previous) => [assessment, ...previous])
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not submit your check-in.') }
    finally { setBusy(false) }
  }

  return <AppScreen>
    <PageHeading title="Health check-in" subtitle="Share what you’re experiencing to get general guidance." />
    <FormField label="Symptoms" placeholder="Example: headache, cough" value={symptoms} onChangeText={setSymptoms} multiline numberOfLines={3} textAlignVertical="top" />
    <FormField label="How long?" placeholder="For example: two days" value={duration} onChangeText={setDuration} />
    <Text accessibilityRole="header" style={{ color: colors.ink, fontSize: 13, fontWeight: '700' }}>How severe does it feel?</Text>
    <View accessibilityRole="radiogroup" accessibilityLabel="Symptom severity" style={{ flexDirection: 'row', gap: 8 }}>{(['mild', 'moderate', 'severe'] as const).map((value) => <Pressable key={value} onPress={() => setSeverity(value)} accessibilityRole="radio" accessibilityState={{ checked: severity === value }} accessibilityHint="Choose the severity that best describes how your symptoms feel." style={({ pressed }) => ({ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: severity === value ? colors.teal : colors.white, opacity: pressed ? 0.8 : 1 })}><Text style={{ textAlign: 'center', color: severity === value ? colors.white : colors.ink, fontWeight: '700' }}>{value[0].toUpperCase() + value.slice(1)}</Text></Pressable>)}</View>
    <FormField label="Additional information (optional)" placeholder="Anything else you want to share" value={information} onChangeText={setInformation} multiline numberOfLines={3} textAlignVertical="top" />
    {!!error && <Notice text={error} danger />}
    <PrimaryButton title="Get general guidance" onPress={() => void submit()} busy={busy} />
    {result && <View accessibilityRole={result.emergency ? 'alert' : undefined} accessibilityLiveRegion={result.emergency ? 'assertive' : 'polite'} style={{ gap: 12, padding: 18, backgroundColor: colors.white, borderRadius: 16, borderWidth: 1, borderColor: result.emergency ? '#e5aaa5' : colors.line }}>
      <Text accessibilityRole="header" style={{ color: result.emergency ? '#a53d3d' : colors.ink, fontWeight: '800', fontSize: 18 }}>{result.emergency ? 'Seek urgent care' : 'Your guidance'}</Text>
      <Text style={{ color: colors.ink, lineHeight: 22 }}>{result.analysis}</Text><Text style={{ color: colors.ink, lineHeight: 22 }}>{result.recommendation}</Text><Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>{result.referral_notice}</Text>
    </View>}
    <Text accessibilityRole="header" style={{ color: colors.ink, fontSize: 18, fontWeight: '800', marginTop: 8 }}>Previous assessments</Text>
    {historyLoading ? <ActivityIndicator accessibilityLabel="Loading previous assessments" color={colors.teal} /> : history.length ? history.slice(0, 5).map((item) => <SectionCard key={item.id} title={item.symptoms.join(', ')} detail={`${new Date(item.created_at).toLocaleDateString()} · ${item.severity} severity${item.emergency ? ' · urgent symptoms reported' : ''}`} icon={item.emergency ? '!' : '♡'} />) : <SectionCard title="No previous assessments" detail="Your private check-in history will appear here." icon="♡" />}
    <Notice text="This check-in does not diagnose or replace a qualified healthcare professional. For urgent or life-threatening symptoms, seek emergency help now." />
    <WhatsAppEmergencyAction />
  </AppScreen>
}
