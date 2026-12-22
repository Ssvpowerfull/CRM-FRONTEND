/** Shared screen lock. The page stays hidden until this password is entered. */
export const SCREEN_PASSWORD = 'GANDHARAGOLAM'

const STORAGE_PREFIX = 'screenUnlock:'

export type ScreenLockKey =
  | 'leads-reports'
  | 'pending-expenses'
  | 'term-wise-dc'
  | 'emp-dc'
  | 'my-payslips'

const LOCK_TITLES: Record<ScreenLockKey, string> = {
  'leads-reports': 'Leads Report',
  'pending-expenses': 'Pending Expenses',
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
export function screenLockForPath(pathname: string, search = ''): ScreenLockKey | null {
  const path = pathOnly(pathname)
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)

  if (path === '/dashboard/reports/leads' || path.startsWith('/dashboard/reports/leads/')) {
    return 'leads-reports'
  }
  if (
    path === '/dashboard/expenses/pending' ||
    path.startsWith('/dashboard/expenses/pending/') ||
    path === '/dashboard/expenses/executive-manager-pending' ||
    path.startsWith('/dashboard/expenses/executive-manager-pending/') ||
    path.startsWith('/dashboard/expenses/manager-update/')
  ) {
    return 'pending-expenses'
  }
  if (path === '/dashboard/expenses/my') {
    const view = params.get('view')
    // The My Expenses page opens on Pending when no view is given.
    if (!view || view === 'pending') return 'pending-expenses'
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

export function isScreenUnlocked(key: ScreenLockKey): boolean {
  if (typeof window === 'undefined') return false
  try {
    return sessionStorage.getItem(STORAGE_PREFIX + key) === '1'
  } catch {
    return false
  }
}

export function unlockScreen(key: ScreenLockKey): void {
  try {
    sessionStorage.setItem(STORAGE_PREFIX + key, '1')
  } catch {
    /* ignore */
  }
}

export function clearScreenUnlocks(): void {
  if (typeof window === 'undefined') return
  try {
    const keys: string[] = []
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const name = sessionStorage.key(i)
      if (name && name.startsWith(STORAGE_PREFIX)) keys.push(name)
    }
    keys.forEach((name) => sessionStorage.removeItem(name))
  } catch {
    /* ignore */
  }
}

export function passwordMatches(value: string): boolean {
  return value === SCREEN_PASSWORD
}
