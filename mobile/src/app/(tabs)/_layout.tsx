import { Redirect, Tabs } from 'expo-router'
import { Text } from 'react-native'
import { LoadingMemorialScreen } from '../../components/LoadingMemorialScreen'
import { colors } from '../../components/ui'
import { useSession } from '../../lib/session'

export default function TabsLayout() {
  const { loading, user } = useSession()
  if (loading) return <LoadingMemorialScreen />
  if (!user) return <Redirect href="/sign-in" />
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.teal, tabBarInactiveTintColor: colors.muted, tabBarStyle: { height: 64, paddingTop: 7, paddingBottom: 7, borderTopColor: colors.line, backgroundColor: colors.white }, tabBarLabelStyle: { fontSize: 10, fontWeight: '600' } }}>
    <Tabs.Screen name="index" options={{ title: 'Home', tabBarLabel: 'Home', tabBarAccessibilityLabel: 'Home tab', tabBarIcon: ({ color }) => <Text accessible={false} style={{ color, fontSize: 20 }}>⌂</Text> }} />
    <Tabs.Screen name="care" options={user.role === 'patient' ? { title: 'Care', tabBarLabel: 'Find care', tabBarAccessibilityLabel: 'Find care tab', tabBarIcon: ({ color }) => <Text accessible={false} style={{ color, fontSize: 18, fontWeight: '700' }}>+</Text> } : { href: null }} />
    <Tabs.Screen name="facility" options={user.role === 'facility' ? { title: 'Facility', tabBarLabel: 'Facility', tabBarAccessibilityLabel: 'Facility tab', tabBarIcon: ({ color }) => <Text accessible={false} style={{ color, fontSize: 17 }}>⌂</Text> } : { href: null }} />
    <Tabs.Screen name="check-in" options={{ href: null }} />
    <Tabs.Screen name="visits" options={user.role === 'patient' || user.role === 'doctor' ? { title: user.role === 'doctor' ? 'Schedule' : 'Visits', tabBarLabel: user.role === 'doctor' ? 'Schedule' : 'Visits', tabBarAccessibilityLabel: user.role === 'doctor' ? 'Schedule tab' : 'Visits tab', tabBarIcon: ({ color }) => <Text accessible={false} style={{ color, fontSize: 17 }}>▦</Text> } : { href: null }} />
    <Tabs.Screen name="messages" options={user.role === 'patient' || user.role === 'doctor' ? { title: 'Messages', tabBarLabel: 'Messages', tabBarAccessibilityLabel: 'Messages tab', tabBarIcon: ({ color }) => <Text accessible={false} style={{ color, fontSize: 17 }}>✉</Text> } : { href: null }} />
    <Tabs.Screen name="chat" options={user.role === 'patient' ? { title: 'Chatbot', tabBarLabel: 'Chatbot', tabBarAccessibilityLabel: 'Chatbot tab', tabBarIcon: ({ color }) => <Text accessible={false} style={{ color, fontSize: 17 }}>✦</Text> } : { href: null }} />
    <Tabs.Screen name="health" options={user.role === 'admin' ? { title: 'Health', tabBarLabel: 'Health', tabBarAccessibilityLabel: 'Health information tab', tabBarIcon: ({ color }) => <Text accessible={false} style={{ color, fontSize: 17 }}>i</Text> } : { href: null }} />
    <Tabs.Screen name="facilities" options={user.role === 'admin' ? { title: 'Facilities', tabBarLabel: 'Facilities', tabBarAccessibilityLabel: 'Facility approvals tab', tabBarIcon: ({ color }) => <Text accessible={false} style={{ color, fontSize: 17 }}>⌖</Text> } : { href: null }} />
    <Tabs.Screen name="users" options={user.role === 'admin' ? { title: 'Users', tabBarLabel: 'Users', tabBarAccessibilityLabel: 'User accounts tab', tabBarIcon: ({ color }) => <Text accessible={false} style={{ color, fontSize: 17 }}>♙</Text> } : { href: null }} />
    <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarLabel: 'Profile', tabBarAccessibilityLabel: 'Profile tab', tabBarIcon: ({ color }) => <Text accessible={false} style={{ color, fontSize: 17 }}>◉</Text> }} />
  </Tabs>
}
