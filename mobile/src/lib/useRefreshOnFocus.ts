import { AppState } from 'react-native'
import { useEffect, useRef } from 'react'

export function useRefreshOnFocus(refresh: () => void | Promise<void>) {
  const refreshRef = useRef(refresh)

  useEffect(() => {
    refreshRef.current = refresh
  }, [refresh])

  useEffect(() => {
    let previousState = String(AppState.currentState ?? 'active')
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (/inactive|background/.test(previousState) && nextState === 'active') {
        void refreshRef.current()
      }
      previousState = nextState
    })
    return () => subscription.remove()
  }, [])
}
