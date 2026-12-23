/** Shared screen lock. The page stays hidden until this password is entered. */
export const SCREEN_PASSWORD = 'GANDHARAGOLAM'

const STORAGE_KEY = 'screenUnlock:all'
const LEGACY_PREFIX = 'screenUnlock:'

export type ScreenLockKey =
  | 'leads-reports'
  | 'term-wise-dc'
  | 'emp-dc'
  | 'my-payslips'

const LOCK_TITLES: Record<ScreenLockKey, string> = {
  'leads-reports': 'Leads Report',
  'term-wise-dc': 'Term-Wise DC',
  'emp-dc': 'Emp DC',
  'my-payslips': 'My Pay Slips',
}

export function screenLockTitle(key: ScreenLockKey): string {
  return LOCK_TITLES[key]
}

function pathOnly(pathname: string): string {
  return pathname.split('?')[0] || pathname
}

/** Which locked screen this dashboard URL belongs to, if any. */
export function screenLockForPath(pathname: string, _search = ''): ScreenLockKey | null {
  const path = pathOnly(pathname)

  if (path === '/dashboard/reports/leads' || path.startsWith('/dashboard/reports/leads/')) {
    return 'leads-reports'
  }
  if (
    path === '/dashboard/dc/client-dc/term-wise' ||
    path.startsWith('/dashboard/dc/client-dc/term-wise/') ||
    path === '/dashboard/dc/term-wise' ||
    path.startsWith('/dashboard/dc/term-wise/')
  ) {
    return 'term-wise-dc'
  }
  if (path === '/dashboard/dc/emp' || path.startsWith('/dashboard/dc/emp/')) {
    return 'emp-dc'
  }
  if (path === '/dashboard/payslips' || path.startsWith('/dashboard/payslips/')) {
    return 'my-payslips'
  }
  return null
}

function currentUserId(): string {
  if (typeof window === 'undefined') return ''
  try {
    const raw = localStorage.getItem('authUser')
    const user = raw ? JSON.parse(raw) : null
    return String(user?._id || user?.id || '')
  } catch {
    return ''
  }
}

/** One unlock opens every remaining locked screen until this login signs out. */
export function isScreenUnlocked(_key?: ScreenLockKey): boolean {
  if (typeof window === 'undefined') return false
  const userId = currentUserId()
  if (!userId) return false
  try {
    return localStorage.getItem(STORAGE_KEY) === userId
  } catch {
    return false
  }
}

export function unlockScreen(_key?: ScreenLockKey): void {
  const userId = currentUserId()
  if (!userId) return
  try {
    localStorage.setItem(STORAGE_KEY, userId)
  } catch {
    /* ignore */
  }
}

export function clearScreenUnlocks(): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.removeItem(STORAGE_KEY)
    const keys: string[] = []
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const name = sessionStorage.key(i)
      if (name && name.startsWith(LEGACY_PREFIX)) keys.push(name)
    }
    keys.forEach((name) => sessionStorage.removeItem(name))
  } catch {
    /* ignore */
  }
}

export function passwordMatches(value: string): boolean {
  return value === SCREEN_PASSWORD
}
