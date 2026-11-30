import { PropsWithChildren, ReactElement, useState } from 'react'
import { ActivityIndicator, Alert, Linking, Pressable, RefreshControlProps, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

export const colors = {
  ink: '#173b37',
  teal: '#127c72',
  softTeal: '#e7f3f0',
  muted: '#647975',
  line: '#dce8e4',
  canvas: '#f5f8f7',
  white: '#ffffff',
  red: '#a53d3d',
}

export function AppScreen({ children, scroll = true, refreshControl }: PropsWithChildren<{ scroll?: boolean; refreshControl?: ReactElement<RefreshControlProps> }>) {
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {scroll ? <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>{children}</ScrollView> : children}
    </SafeAreaView>
  )
}

export function BrandMark() {
  return <View style={styles.brandRow}><View style={styles.mark}><Text style={styles.markText}>+</Text></View><View><Text style={styles.brand}>SMARTCARE <Text style={styles.brandAI}>AI</Text></Text><Text style={styles.brandCaption}>YOUR HEALTH, WITH YOU</Text></View></View>
}

export function PageHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return <View style={styles.heading}><Text accessibilityRole="header" style={styles.title}>{title}</Text><Text style={styles.subtitle}>{subtitle}</Text></View>
}

export function FormField({ label, ...props }: TextInputProps & { label: string }) {
  const [passwordVisible, setPasswordVisible] = useState(false)
  const { secureTextEntry, ...inputProps } = props
  return <View style={styles.fieldGroup}><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={styles.label}>{label}</Text>{secureTextEntry && <Pressable accessibilityRole="button" accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'} accessibilityState={{ selected: passwordVisible }} hitSlop={8} onPress={() => setPasswordVisible((visible) => !visible)}><Text style={{ color: colors.teal, fontSize: 12, fontWeight: '700' }}>{passwordVisible ? 'Hide' : 'Show'}</Text></Pressable>}</View><TextInput placeholderTextColor={colors.muted} style={styles.input} accessibilityLabel={label} autoCapitalize="none" secureTextEntry={secureTextEntry && !passwordVisible} {...inputProps} /></View>
}

export function PrimaryButton({ title, onPress, busy = false, disabled = false }: { title: string; onPress: () => void; busy?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={busy ? `${title}, in progress` : title} accessibilityState={{ disabled: busy || disabled, busy }} onPress={onPress} disabled={busy || disabled} style={({ pressed }) => [styles.primary, pressed && styles.pressed, (busy || disabled) && styles.disabled]}>
    {busy ? <ActivityIndicator accessibilityLabel={`${title}, in progress`} color={colors.white} /> : <Text style={styles.primaryText}>{title}</Text>}
  </Pressable>
}

export function TextAction({ title, onPress, disabled = false, accessibilityState, accessibilityHint }: { title: string; onPress: () => void; disabled?: boolean; accessibilityState?: { disabled?: boolean; selected?: boolean; checked?: boolean; busy?: boolean }; accessibilityHint?: string }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ ...accessibilityState, disabled: disabled || accessibilityState?.disabled }} accessibilityHint={accessibilityHint} disabled={disabled} hitSlop={8} onPress={onPress} style={({ pressed }) => [{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }, pressed && !disabled && styles.pressed, disabled && styles.disabled]}><Text style={styles.action}>{title}</Text></Pressable>
}

export function WhatsAppEmergencyAction() {
  const number = '23278684382'
  const link = `https://wa.me/${number}?text=${encodeURIComponent('I need urgent health assistance. Please contact me.')}`
  return <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(link).catch(() => Alert.alert('Could not open WhatsApp', 'Please try again or contact a healthcare facility directly.')) }} style={{ padding: 14, borderRadius: 13, backgroundColor: colors.softTeal, borderWidth: 1, borderColor: colors.line }}>
    <Text style={{ color: colors.teal, fontWeight: '800' }}>WhatsApp emergency contact · +232 78 684382</Text>
    <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 4 }}>Opens a message to this contact. WhatsApp is not an emergency service and may not respond immediately. Do not delay urgent care.</Text>
  </Pressable>
}

export function Notice({ text, danger = false }: { text: string; danger?: boolean }) {
  return <View accessibilityRole={danger ? 'alert' : undefined} accessibilityLiveRegion={danger ? 'assertive' : 'polite'} style={[styles.notice, danger && styles.noticeDanger]}><Text style={[styles.noticeText, danger && styles.noticeTextDanger]}>{text}</Text></View>
}

export function SectionCard({ title, detail, icon, onPress }: { title: string; detail: string; icon: string; onPress?: () => void }) {
  const content = <><View style={styles.cardIcon}><Text style={styles.cardIconText}>{icon}</Text></View><View style={styles.cardCopy}><Text style={styles.cardTitle}>{title}</Text><Text style={styles.cardDetail}>{detail}</Text></View><Text style={styles.chevron}>›</Text></>
  if (!onPress) return <View style={styles.sectionCard}>{content}</View>
  return <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${detail}`} onPress={onPress} style={({ pressed }) => [styles.sectionCard, pressed && styles.cardPressed]}>{content}</Pressable>
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  content: { flexGrow: 1, padding: 24, paddingBottom: 36, gap: 18 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18 },
  mark: { width: 48, height: 48, borderRadius: 15, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' },
  markText: { color: colors.white, fontSize: 34, lineHeight: 38, fontWeight: '300' },
  brand: { color: colors.ink, fontSize: 15, fontWeight: '800', letterSpacing: 1.3 },
  brandAI: { color: colors.teal },
  brandCaption: { color: colors.muted, fontSize: 9, letterSpacing: 1.3, marginTop: 3 },
  heading: { gap: 7, marginBottom: 7 },
  title: { color: colors.ink, fontSize: 29, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  fieldGroup: { gap: 7 },
  label: { color: colors.ink, fontWeight: '700', fontSize: 13 },
  input: { minHeight: 52, borderWidth: 1, borderColor: colors.line, borderRadius: 14, backgroundColor: colors.white, paddingHorizontal: 15, color: colors.ink, fontSize: 16 },
  primary: { minHeight: 54, borderRadius: 15, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, marginTop: 4 },
  primaryText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  disabled: { opacity: 0.55 },
  action: { color: colors.teal, fontSize: 14, fontWeight: '700' },
  notice: { backgroundColor: colors.softTeal, borderRadius: 13, padding: 14 },
  noticeDanger: { backgroundColor: '#fff0ef' },
  noticeText: { color: colors.ink, fontSize: 13, lineHeight: 19 },
  noticeTextDanger: { color: colors.red },
  sectionCard: { minHeight: 84, padding: 15, flexDirection: 'row', alignItems: 'center', gap: 13, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 17 },
  cardPressed: { backgroundColor: colors.softTeal },
  cardIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softTeal },
  cardIconText: { fontSize: 19, fontWeight: '800', color: colors.teal },
  cardCopy: { flex: 1, gap: 4 },
  cardTitle: { color: colors.ink, fontWeight: '700', fontSize: 15 },
  cardDetail: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  chevron: { color: colors.teal, fontSize: 28, fontWeight: '300' },
})
