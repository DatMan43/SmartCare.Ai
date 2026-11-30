import { Redirect } from 'expo-router'
import { useSession } from '../lib/session'
import { LoadingMemorialScreen } from '../components/LoadingMemorialScreen'

export default function IndexRoute() {
  const { loading, user } = useSession()
  if (loading) return <LoadingMemorialScreen />
  return <Redirect href={user ? '/(tabs)' : '/sign-in'} />
}
