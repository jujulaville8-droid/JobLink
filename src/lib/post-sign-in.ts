import { getSafeReturnTo } from './return-to'

export const SEEKER_JOBS_PATH = '/browse-jobs'

export function postSignInDestination(
  role: string,
  returnTo: string | null,
  employerDestination: string,
): string {
  return getSafeReturnTo(returnTo)
    ?? (role === 'admin' ? '/dashboard' : role === 'employer' ? employerDestination : SEEKER_JOBS_PATH)
}
