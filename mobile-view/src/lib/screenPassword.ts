import AsyncStorage from '@react-native-async-storage/async-storage';

/** Shared screen lock. The screen stays hidden until this password is entered. */
export const SCREEN_PASSWORD = 'GANDHARAGOLAM';

const STORAGE_KEY = 'screenUnlock:all';

export type ScreenLockKey =
  | 'leads-reports'
  | 'term-wise-dc'
  | 'emp-dc'
  | 'my-payslips';

const LOCK_TITLES: Record<ScreenLockKey, string> = {
  'leads-reports': 'Leads Report',
  'term-wise-dc': 'Term-Wise DC',
  'emp-dc': 'Emp DC',
  'my-payslips': 'My Pay Slips',
};

let unlockedUserId = '';

export function screenLockTitle(key: ScreenLockKey): string {
  return LOCK_TITLES[key];
}

/** Restore the unlock saved for this signed-in user. */
export async function hydrateScreenUnlocks(userId: string): Promise<void> {
  if (!userId) {
    unlockedUserId = '';
    return;
  }
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    unlockedUserId = stored === userId ? userId : '';
  } catch {
    unlockedUserId = '';
  }
}

/** One unlock opens every remaining locked screen until this login signs out. */
export function isScreenUnlocked(_key?: ScreenLockKey): boolean {
  return !!unlockedUserId;
}

export async function unlockScreen(userId: string, _key?: ScreenLockKey): Promise<void> {
  if (!userId) return;
  unlockedUserId = userId;
  try {
    await AsyncStorage.setItem(STORAGE_KEY, userId);
  } catch {
    /* keep the in-memory unlock for this app session */
  }
}

export async function clearScreenUnlocks(): Promise<void> {
  unlockedUserId = '';
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function passwordMatches(value: string): boolean {
  return value === SCREEN_PASSWORD;
}
