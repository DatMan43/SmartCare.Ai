import * as Notifications from 'expo-notifications'
import { AndroidImportance } from 'expo-notifications'
import Constants from 'expo-constants'
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'
import { api } from './api'

const PUSH_TOKEN_KEY = 'smartcare.expo-push-token'

export async function hasRegisteredPushToken(): Promise<boolean> {
  return Boolean(await SecureStore.getItemAsync(PUSH_TOKEN_KEY))
}

export async function enablePushNotifications(authToken: string): Promise<boolean> {
  if (Platform.OS === 'web') throw new Error('Push notifications are available in the iOS and Android apps.')
  let permission = await Notifications.getPermissionsAsync()
  if (!permission.granted) permission = await Notifications.requestPermissionsAsync()
  if (!permission.granted) return false

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('smartcare-updates', {
      name: 'SmartCare updates',
      importance: AndroidImportance.DEFAULT,
      sound: 'default',
    })
  }

  const projectId = Constants.expoConfig?.extra?.eas?.projectId
  if (!projectId) throw new Error('Push notifications are not configured for this app.')
  const result = await Notifications.getExpoPushTokenAsync({ projectId })
  await api('auth/push-device/', {
    method: 'POST',
    token: authToken,
    body: { token: result.data, platform: Platform.OS },
  })
  await SecureStore.setItemAsync(PUSH_TOKEN_KEY, result.data)
  return true
}

export async function disablePushNotifications(authToken: string): Promise<void> {
  const pushToken = await SecureStore.getItemAsync(PUSH_TOKEN_KEY)
  if (!pushToken) return
  await api('auth/push-device/', { method: 'DELETE', token: authToken, body: { token: pushToken } })
  await SecureStore.deleteItemAsync(PUSH_TOKEN_KEY)
}
