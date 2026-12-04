import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { TextInput } from 'react-native'
import { createNavigationContainerRef, DefaultTheme, NavigationContainer, NavigationIndependentTree, StackActions, type Theme } from '@react-navigation/native'
import { createNativeStackNavigator, type NativeStackNavigationProp } from '@react-navigation/native-stack'
import { JobDetailScreen, JobsScreen, type CategoryRequest } from './JobScreens'
import { getJobState, takeJobsIntent } from './jobState'
import type { Job } from './jobs'
import { C } from './ui'

export type JobsStackParams = { JobsList: undefined; JobDetail: { job: Job; saved: boolean } }
const Stack = createNativeStackNavigator<JobsStackParams>()
// Transparent container so the shell's wash shows through the list exactly as before
const theme: Theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: 'transparent', primary: C.teal } }
const detailParams = (job: Job) => ({ job, saved: getJobState().saved.has(job.id) })

function JobsList({ navigation, searchRef, categoryRequest, active }: { navigation: NativeStackNavigationProp<JobsStackParams, 'JobsList'>; searchRef: RefObject<TextInput | null>; categoryRequest: CategoryRequest | null; active: boolean }) {
  const open = useCallback((job: Job) => navigation.push('JobDetail', detailParams(job)), [navigation])
  return <JobsScreen open={open} searchRef={searchRef} categoryRequest={categoryRequest} active={active} />
}

// Find jobs tab: its own independent navigation tree, so the custom tab shell around it is untouched.
// `active` is true while the tab is showing; that is when a pending request from Home is taken and acted on.
export function JobsStack({ active, signIn, onChanged }: { active: boolean; signIn: () => void; onChanged: () => void }) {
  const nav = useRef(createNavigationContainerRef<JobsStackParams>()).current
  const searchRef = useRef<TextInput>(null)
  // Category taps from Home: a fresh id per tap so the list applies each one exactly once, even the same category twice
  const [categoryRequest, setCategoryRequest] = useState<CategoryRequest | null>(null)
  const requestId = useRef(0)
  const activeRef = useRef(active)
  activeRef.current = active
  const consume = useCallback(() => {
    if (!activeRef.current || !nav.isReady()) return // stays pending until the stack can act on it
    const next = takeJobsIntent()
    if (!next) return
    const route = nav.getCurrentRoute()
    if (next.kind === 'open') {
      // Already showing this job: nothing to do. Otherwise push exactly as an in-tab tap would.
      if (route?.name === 'JobDetail' && (route.params as JobsStackParams['JobDetail']).job.id === next.job.id) return
      nav.dispatch(StackActions.push('JobDetail', detailParams(next.job)))
      return
    }
    // Search, category and all jobs: back to the list first if a detail is open
    const onDetail = route?.name !== 'JobsList'
    if (onDetail) nav.dispatch(StackActions.popToTop())
    if (next.kind === 'category') { setCategoryRequest({ id: ++requestId.current, category: next.category }); return }
    // All jobs: an empty category is a full reset (category, job type, search text, scroll to top)
    if (next.kind === 'all') { setCategoryRequest({ id: ++requestId.current, category: '' }); return }
    // Search: focus once the field is on screen
    setTimeout(() => { if (activeRef.current) searchRef.current?.focus() }, onDetail ? 400 : 80)
  }, [nav])
  useEffect(() => { if (active) consume() }, [active, consume])
  return <NavigationIndependentTree><NavigationContainer ref={nav} theme={theme} onReady={consume}>
    <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: true, fullScreenGestureEnabled: true }}>
      <Stack.Screen name="JobsList" options={{ contentStyle: { backgroundColor: 'transparent' } }}>
        {({ navigation }) => <JobsList navigation={navigation} searchRef={searchRef} categoryRequest={categoryRequest} active={active} />}
      </Stack.Screen>
      <Stack.Screen name="JobDetail" options={{ contentStyle: { backgroundColor: C.bg } }}>
        {({ navigation, route }) => <JobDetailScreen job={route.params.job} initialSaved={route.params.saved}
          close={() => navigation.goBack()} signIn={signIn} onChanged={onChanged} />}
      </Stack.Screen>
    </Stack.Navigator>
  </NavigationContainer></NavigationIndependentTree>
}
