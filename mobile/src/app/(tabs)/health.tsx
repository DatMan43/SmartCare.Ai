import { useEffect, useState } from 'react'
import { ActivityIndicator, Text, View } from 'react-native'
import { AppScreen, colors, Notice, PageHeading, SectionCard } from '../../components/ui'
import { api } from '../../lib/api'
import { useRefreshOnFocus } from '../../lib/useRefreshOnFocus'

type Article = { id: number; title: string; category: string; content: string; source: string; when_to_seek_care: string }

export default function HealthInformationScreen() {
  const [articles, setArticles] = useState<Article[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const load = () => {
    setLoading(true)
    setError('')
    void api<Article[]>('articles/').then(setArticles).catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not load health information.')).finally(() => setLoading(false))
  }
  useEffect(load, [])
  useRefreshOnFocus(load)
  return <AppScreen>
    <PageHeading title="Health information" subtitle="Published information managed by SmartCare administrators." />
    {error ? <Notice text={error} danger /> : null}
    {loading ? <ActivityIndicator accessibilityLabel="Loading health information" color={colors.teal} /> : articles.length === 0 ? <SectionCard title="Articles are being prepared" detail="Reviewed, published health information will appear here." icon="i" /> : articles.map((article) => <View key={article.id} style={{ padding: 16, gap: 10, backgroundColor: colors.white, borderRadius: 16, borderWidth: 1, borderColor: colors.line }}>
      <Text style={{ color: colors.teal, fontSize: 12, fontWeight: '800', textTransform: 'capitalize' }}>{article.category.replaceAll('_', ' ')}</Text>
      <Text accessibilityRole="header" style={{ color: colors.ink, fontSize: 18, fontWeight: '800' }}>{article.title}</Text>
      <Text style={{ color: colors.ink, fontSize: 14, lineHeight: 21 }}>{article.content}</Text>
      {article.source ? <Text style={{ color: colors.muted, fontSize: 12 }}>Source: {article.source}</Text> : null}
      {article.when_to_seek_care ? <View style={{ padding: 12, backgroundColor: colors.softTeal, borderRadius: 12, gap: 5 }}><Text accessibilityRole="header" style={{ color: colors.ink, fontWeight: '700' }}>When to seek care</Text><Text style={{ color: colors.ink, lineHeight: 20 }}>{article.when_to_seek_care}</Text></View> : null}
    </View>)}
    <Notice text="Health information is general and does not replace a consultation with a qualified health professional." />
  </AppScreen>
}
