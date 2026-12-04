import { useCallback } from 'react'
import { DefaultTheme, NavigationContainer, NavigationIndependentTree, type Theme } from '@react-navigation/native'
import { createNativeStackNavigator, type NativeStackScreenProps } from '@react-navigation/native-stack'
import { JobDetailScreen, JobsScreen } from './JobScreens'
import { getJobState } from './jobState'
import type { Job } from './jobs'
import { C } from './ui'

export type JobsStackParams = { JobsList: undefined; JobDetail: { job: Job; saved: boolean } }
const Stack = createNativeStackNavigator<JobsStackParams>()
// Transparent container so the shell's wash shows through the list exactly as before
const theme: Theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: 'transparent', primary: C.teal } }

function JobsList({ navigation }: NativeStackScreenProps<JobsStackParams, 'JobsList'>) {
  const open = useCallback((job: Job) => navigation.push('JobDetail', { job, saved: getJobState().saved.has(job.id) }), [navigation])
  return <JobsScreen open={open} />
}

// Find jobs tab: its own independent navigation tree, so the custom tab shell around it is untouched
export function JobsStack({ signIn, onChanged }: { signIn: () => void; onChanged: () => void }) {
  return <NavigationIndependentTree><NavigationContainer theme={theme}>
    <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: true, fullScreenGestureEnabled: true }}>
      <Stack.Screen name="JobsList" component={JobsList} options={{ contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="JobDetail" options={{ contentStyle: { backgroundColor: C.bg } }}>
        {({ navigation, route }) => <JobDetailScreen job={route.params.job} initialSaved={route.params.saved}
          close={() => navigation.goBack()} signIn={signIn} onChanged={onChanged} />}
      </Stack.Screen>
    </Stack.Navigator>
  </NavigationContainer></NavigationIndependentTree>
}
