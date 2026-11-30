import { ActivityIndicator, Text, View } from 'react-native'
import { colors } from './ui'

export function LoadingMemorialScreen() {
  return <View accessibilityLabel="SmartCare AI loading" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, backgroundColor: colors.canvas }}>
    <View style={{ width: 86, height: 86, borderRadius: 43, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, marginBottom: 30 }}>
      <Text style={{ color: colors.teal, fontSize: 35, fontWeight: '300' }}>✚</Text>
    </View>
    <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 2.2 }}>IN LOVING MEMORY OF</Text>
    <Text style={{ color: colors.ink, fontSize: 29, fontWeight: '700', letterSpacing: 0.4, marginTop: 10, textAlign: 'center' }}>Dr. Keitell</Text>
    <View style={{ width: 42, height: 1, backgroundColor: colors.teal, marginVertical: 24 }} />
    <Text style={{ color: colors.teal, fontSize: 14, fontWeight: '800', letterSpacing: 1.6 }}>SMARTCARE AI</Text>
    <ActivityIndicator accessibilityLabel="Loading SmartCare" size="small" color={colors.teal} style={{ marginTop: 30 }} />
  </View>
}
