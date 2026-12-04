import { useCallback, useEffect, useState } from 'react'
import { useFonts } from 'expo-font'
import * as SplashScreen from 'expo-splash-screen'
import { Fraunces_500Medium, Fraunces_600SemiBold, Fraunces_700Bold } from '@expo-google-fonts/fraunces'
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { Auth } from './src/Auth'
import { configured } from './src/client'
import { JobDetail } from './src/JobScreens'
import { JobsStack } from './src/JobsStack'
import { HomeScreen } from './src/HomeScreen'
import { AccountScreen, LibraryScreen } from './src/AccountScreens'
import { OfflineBanner } from './src/connectivity'
import { C, Empty, F, G, glassShadow, Icon, s, SPACE, Wash } from './src/ui'
import type { Job } from './src/jobs'

const tabs = [
  { id: 'home', label: 'Home', icon: 'home-outline' },
  { id: 'jobs', label: 'Find jobs', icon: 'search-outline' },
  { id: 'saved', label: 'Saved', icon: 'bookmark-outline' },
  { id: 'applications', label: 'Applications', icon: 'paper-plane-outline' },
  { id: 'account', label: 'Account', icon: 'person-circle-outline' },
] as const
type TabId = (typeof tabs)[number]['id']
function Shell() {
  const [tab, setTabState] = useState<TabId>('home')
  // Tabs mount lazily on first visit, then stay mounted (hidden) so scroll, search and filters survive switching
  const [visited, setVisited] = useState<ReadonlySet<TabId>>(() => new Set<TabId>(['home']))
  const setTab = useCallback((id: TabId) => { setTabState(id); setVisited(v => v.has(id) ? v : new Set(v).add(id)) }, [])
  const signIn = useCallback(() => setTab('account'), [setTab])
  const [job, setJob] = useState<Job | null>(null)
  const [revision, setRevision] = useState(0)
  const onChanged = useCallback(() => setRevision(v => v + 1), [])
  return <View style={{ flex: 1, backgroundColor: C.bg }}><Wash />
  <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
    <StatusBar style="dark" />
    <View style={[s.row, { paddingHorizontal: SPACE.gutter, paddingVertical: SPACE.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: G.line, backgroundColor: G.header }]}>
      <Image source={require('./assets/joblink-icon.png')} style={{ width: 36, height: 36 }} resizeMode="contain" accessibilityLabel="JobLinks" />
      <Text style={{ fontFamily: F.headingBold, color: C.teal, fontSize: 22, letterSpacing: -.3 }}>JobLinks</Text>
      <View style={{ flex: 1 }} /><Text style={{ fontFamily: F.medium, fontSize: 10, letterSpacing: 1.5, color: C.muted }}>ANTIGUA & BARBUDA</Text>
    </View>
    <OfflineBanner />
    <View style={{ flex: 1 }}>
      {!configured ? <Empty full title="Connect your JobLinks app" body="Add the public Supabase URL and publishable key to the app environment. Never use a service-role key." />
        : tabs.map(({ id }) => visited.has(id) && <View key={id} style={{ flex: 1, display: tab === id ? 'flex' : 'none' }}>
          {id === 'home' ? <HomeScreen active={tab === 'home'} go={setTab} />
            : id === 'jobs' ? <JobsStack active={tab === 'jobs'} signIn={signIn} onChanged={onChanged} />
            : id === 'account' ? <AccountScreen />
            : <LibraryScreen mode={id} active={tab === id} open={setJob} signIn={signIn} revision={revision} browseJobs={() => setTab('jobs')} />}
        </View>)}
    </View>
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', marginHorizontal: 14, marginBottom: 10, padding: 6, borderRadius: 22, backgroundColor: G.dock, borderWidth: 1, borderColor: G.ring, borderTopColor: G.edge, ...glassShadow }}>
      {tabs.map(item => <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{ selected: tab === item.id }} onPress={() => setTab(item.id)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 48, paddingVertical: 6, borderRadius: 16, backgroundColor: tab === item.id ? G.active : 'transparent' }}>
        <Icon name={item.icon} color={tab === item.id ? C.teal : C.muted} /><Text style={{ fontFamily: tab === item.id ? F.bold : F.medium, fontSize: 10, color: tab === item.id ? C.teal : C.muted }}>{item.label}</Text>
        {tab === item.id && <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: C.teal }} />}
      </Pressable>)}
    </View>
    {/* Saved and Applications tabs still open details in the sheet; Find jobs uses its native stack */}
    <JobDetail job={job} close={() => setJob(null)} signIn={signIn} onChanged={onChanged} />
  </SafeAreaView></View>
}
// Keep the native splash up until fonts are ready; a no-op if it has already hidden (e.g. fast refresh)
SplashScreen.preventAutoHideAsync().catch(() => {})
// Shown in place of the UI while fonts load: ivory background with the logo mark, matching the native splash
function StartupMark() {
  return <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
    <StatusBar style="dark" />
    <Image source={require('./assets/joblink-icon.png')} style={{ width: 120, height: 120 }} resizeMode="contain" accessibilityLabel="JobLinks" />
  </View>
}
export default function App() {
  const [fontsLoaded, fontError] = useFonts({ Fraunces_500Medium, Fraunces_600SemiBold, Fraunces_700Bold, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold })
  const ready = fontsLoaded || !!fontError
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}) }, [ready])
  if (!fontsLoaded) return <StartupMark />
  return <GestureHandlerRootView style={{ flex: 1 }}><SafeAreaProvider><Auth><Shell /></Auth></SafeAreaProvider></GestureHandlerRootView>
}
