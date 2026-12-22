/** Shared screen lock. The screen stays hidden until this password is entered. */
export const SCREEN_PASSWORD = 'GANDHARAGOLAM';

export type ScreenLockKey =
  | 'leads-reports'
  | 'pending-expenses'
  | 'term-wise-dc'
  | 'emp-dc'
  | 'my-payslips';

const LOCK_TITLES: Record<ScreenLockKey, string> = {
  'leads-reports': 'Leads Report',
  'pending-expenses': 'Pending Expenses',
  'term-wise-dc': 'Term-Wise DC',
  'emp-dc': 'Emp DC',
  'my-payslips': 'My Pay Slips',
};

const unlocked = new Set<ScreenLockKey>();

export function screenLockTitle(key: ScreenLockKey): string {
  return LOCK_TITLES[key];
}

export function isScreenUnlocked(key: ScreenLockKey): boolean {
  return unlocked.has(key);
}

export function unlockScreen(key: ScreenLockKey): void {
  unlocked.add(key);
}

export function clearScreenUnlocks(): void {
  unlocked.clear();
}

export function passwordMatches(value: string): boolean {
  return value === SCREEN_PASSWORD;
}
