import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Alert, Modal, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native'
import { AppScreen, colors, FormField, Notice, PageHeading, PrimaryButton, SectionCard, TextAction } from '../../components/ui'
import { api } from '../../lib/api'
import { useSession } from '../../lib/session'

type AdminUser = {
  id: number
  username: string
  email: string
  first_name: string
  last_name: string
  role: 'patient' | 'doctor' | 'facility' | 'admin'
  phone: string
  location: string
  is_active: boolean
}
type EditorMode = 'create' | 'edit' | 'password' | null
type UserForm = Pick<AdminUser, 'username' | 'email' | 'first_name' | 'last_name' | 'role' | 'phone' | 'location' | 'is_active'> & { password: string }
const emptyForm: UserForm = { username: '', email: '', first_name: '', last_name: '', role: 'patient', phone: '', location: '', is_active: true, password: '' }

export default function AdminUsersScreen() {
  const { user, token } = useSession()
  const [users, setUsers] = useState<AdminUser[]>([])
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<EditorMode>(null)
  const [selected, setSelected] = useState<AdminUser | null>(null)
  const [form, setForm] = useState<UserForm>(emptyForm)

  const loadUsers = useCallback(async () => {
    if (user?.role !== 'admin' || !token) return
    setError('')
    try {
      setUsers(await api<AdminUser[]>('admin/users/', { token }))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load user accounts.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [token, user?.role])

  useEffect(() => { void loadUsers() }, [loadUsers])

  const visibleUsers = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return users
    return users.filter((account) => `${account.first_name} ${account.last_name} ${account.username} ${account.email} ${account.role}`.toLowerCase().includes(query))
  }, [search, users])

  function openEditor(nextMode: Exclude<EditorMode, null>, account?: AdminUser) {
    setSelected(account ?? null)
    setForm(account ? { ...account, password: '' } : { ...emptyForm })
    setError('')
    setMode(nextMode)
  }

  async function save() {
    if (!token || !mode) return
    setError('')
    if (mode === 'create' && (!form.username.trim() || form.password.length < 8)) {
      setError('Enter a username and a temporary password of at least 8 characters.')
      return
    }
    if (mode === 'password' && form.password.length < 8) {
      setError('The new password must be at least 8 characters.')
      return
    }
    setBusy(true)
    try {
      if (mode === 'password') {
        await api(`admin/users/${selected?.id}/`, { method: 'PATCH', token, body: { password: form.password } })
      } else if (mode === 'create') {
        const { password, ...details } = form
        await api('admin/users/', { method: 'POST', token, body: { ...details, password } })
      } else if (selected) {
        const { password: _password, ...details } = form
        await api(`admin/users/${selected.id}/`, { method: 'PATCH', token, body: details })
      }
      setMode(null)
      await loadUsers()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The account could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  async function toggleActive(account: AdminUser) {
    if (!token) return
    setError('')
    setBusy(true)
    try {
      await api(`admin/users/${account.id}/`, { method: 'PATCH', token, body: { is_active: !account.is_active } })
      await loadUsers()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Account status could not be updated.')
    } finally {
      setBusy(false)
    }
  }

  function confirmDelete(account: AdminUser) {
    Alert.alert('Delete account?', `Permanently delete @${account.username}? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { void (async () => {
        if (!token) return
        setBusy(true)
        setError('')
        try {
          await api(`admin/users/${account.id}/`, { method: 'DELETE', token })
          await loadUsers()
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : 'The account could not be deleted.')
        } finally {
          setBusy(false)
        }
      })() } },
    ])
  }

  if (user?.role !== 'admin') return <AppScreen><PageHeading title="Not authorized" subtitle="This account does not have administrator access." /></AppScreen>

  return <AppScreen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void loadUsers() }} />}>
    <PageHeading title="User accounts" subtitle="Manage accounts securely from your phone." />
    <PrimaryButton title="＋  Add user account" onPress={() => openEditor('create')} />
    <TextInput value={search} onChangeText={setSearch} placeholder="Search name, username, email, or role" placeholderTextColor={colors.muted} accessibilityLabel="Search user accounts" style={{ minHeight: 50, paddingHorizontal: 15, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, color: colors.ink }} />
    {error && !mode ? <Notice text={error} danger /> : null}
    {loading ? <ActivityIndicator accessibilityLabel="Loading user accounts" color={colors.teal} /> : visibleUsers.length === 0 ? <SectionCard title="No user accounts found" detail={search ? 'Try a different search.' : 'Accounts will appear here when available.'} icon="♙" /> : <>
      <Text accessibilityRole="text" accessibilityLiveRegion="polite" style={{ color: colors.muted, fontSize: 13 }}>{visibleUsers.length} {visibleUsers.length === 1 ? 'account' : 'accounts'}</Text>
      {visibleUsers.map((account) => <View key={account.id} style={{ gap: 9, padding: 15, backgroundColor: colors.white, borderRadius: 17, borderWidth: 1, borderColor: colors.line }}>
        <Text style={{ color: colors.ink, fontWeight: '800', fontSize: 16 }}>{`${account.first_name} ${account.last_name}`.trim() || account.username}</Text>
        <Text style={{ color: colors.muted, fontSize: 13 }}>@{account.username}{account.email ? ` · ${account.email}` : ''}</Text>
        <Text style={{ color: colors.muted, fontSize: 12 }}>{account.role} · {account.is_active ? 'Active' : 'Disabled'}{account.location ? ` · ${account.location}` : ''}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingTop: 2 }}>
          <TextAction title="Edit" onPress={() => openEditor('edit', account)} />
          <TextAction title={account.is_active ? 'Deactivate' : 'Activate'} onPress={() => { void toggleActive(account) }} />
          <TextAction title="Reset password" onPress={() => openEditor('password', account)} />
          <TextAction title="Delete" onPress={() => confirmDelete(account)} />
        </View>
      </View>)}
    </>}
    <Text style={{ color: colors.muted, fontSize: 12 }}>User information and management actions are restricted to administrators by the server.</Text>

    <Modal visible={mode !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => { if (!busy) setMode(null) }}>
      <View accessibilityViewIsModal style={{ flex: 1, backgroundColor: colors.canvas }}>
        <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 32, paddingBottom: 48, gap: 15 }} keyboardShouldPersistTaps="handled">
          <PageHeading title={mode === 'create' ? 'Add user' : mode === 'password' ? 'Reset password' : 'Edit user'} subtitle={mode === 'password' ? `Set a new password for @${selected?.username}.` : 'Changes are saved to the shared SmartCare account database.'} />
          {mode !== 'password' && <>
            <FormField label="Username" value={form.username} editable={mode === 'create'} onChangeText={(value) => setForm((current) => ({ ...current, username: value }))} />
            <FormField label="First name" value={form.first_name} onChangeText={(value) => setForm((current) => ({ ...current, first_name: value }))} autoCapitalize="words" />
            <FormField label="Last name" value={form.last_name} onChangeText={(value) => setForm((current) => ({ ...current, last_name: value }))} autoCapitalize="words" />
            <FormField label="Email" value={form.email} onChangeText={(value) => setForm((current) => ({ ...current, email: value }))} keyboardType="email-address" />
            <FormField label="Phone" value={form.phone} onChangeText={(value) => setForm((current) => ({ ...current, phone: value }))} keyboardType="phone-pad" />
            <FormField label="Location" value={form.location} onChangeText={(value) => setForm((current) => ({ ...current, location: value }))} />
            <Text style={{ color: colors.ink, fontWeight: '700' }}>Account role</Text>
            <View accessibilityRole="radiogroup" accessibilityLabel="Account role" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{(['patient', 'doctor', 'facility', 'admin'] as const).map((role) => <Pressable key={role} onPress={() => setForm((current) => ({ ...current, role }))} accessibilityRole="radio" accessibilityState={{ checked: form.role === role }} style={{ minWidth: '47%', minHeight: 48, flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: form.role === role ? colors.teal : colors.white }}><Text style={{ color: form.role === role ? colors.white : colors.ink, fontWeight: '700', fontSize: 12 }}>{role}</Text></Pressable>)}</View>
            {mode === 'edit' && <>
              <Text style={{ color: colors.ink, fontWeight: '700' }}>Account status</Text>
              <View accessibilityRole="radiogroup" accessibilityLabel="Account status" style={{ flexDirection: 'row', gap: 8 }}>{([true, false] as const).map((active) => <Pressable key={String(active)} onPress={() => setForm((current) => ({ ...current, is_active: active }))} accessibilityRole="radio" accessibilityState={{ checked: form.is_active === active }} style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: form.is_active === active ? colors.teal : colors.white }}><Text style={{ color: form.is_active === active ? colors.white : colors.ink, fontWeight: '700' }}>{active ? 'Active' : 'Disabled'}</Text></Pressable>)}</View>
            </>}
          </>}
          {(mode === 'create' || mode === 'password') && <FormField label={mode === 'create' ? 'Temporary password (8+ characters)' : 'New password (8+ characters)'} value={form.password} onChangeText={(value) => setForm((current) => ({ ...current, password: value }))} secureTextEntry textContentType="newPassword" />}
          {error ? <Notice text={error} danger /> : null}
          <PrimaryButton title={mode === 'create' ? 'Create account' : mode === 'password' ? 'Save new password' : 'Save changes'} onPress={() => { void save() }} busy={busy} />
          <TextAction title="Cancel" onPress={() => { if (!busy) setMode(null) }} />
        </ScrollView>
      </View>
    </Modal>
  </AppScreen>
}
