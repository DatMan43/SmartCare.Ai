import { router, Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import * as Notifications from 'expo-notifications'
import { useEffect } from 'react'
import { SessionProvider } from '../lib/session'
import { colors } from '../components/ui'

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

export default function RootLayout() {
  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const type = response.notification.request.content.data?.type
      if (type === 'message') router.push('/(tabs)/messages')
      if (type === 'appointment') router.push('/(tabs)/visits')
    })
    return () => subscription.remove()
  }, [])

  return <SessionProvider>
    <StatusBar style="dark" />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas }, animation: 'slide_from_right' }} />
  </SessionProvider>
}
