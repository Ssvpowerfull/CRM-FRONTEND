import React from 'react';
import ScreenPasswordGate from '../components/ScreenPasswordGate';
import { toMyExpenseView } from '../lib/expenseApproval';
import type { ScreenLockKey } from '../lib/screenPassword';

export function withScreenLock<P extends object>(Screen: React.ComponentType<P>, lockKey: ScreenLockKey) {
  function LockedScreen(props: P) {
    return (
      <ScreenPasswordGate lockKey={lockKey}>
        <Screen {...props} />
      </ScreenPasswordGate>
    );
  }
  LockedScreen.displayName = `Locked(${Screen.displayName || Screen.name || 'Screen'})`;
  return LockedScreen;
}

/** My Expenses opens on Pending unless a view is passed. Only that Pending view is locked. */
export function withPendingExpenseLock<P extends { route?: { params?: { view?: string } } }>(
  Screen: React.ComponentType<P>,
) {
  function LockedMyExpenses(props: P) {
    const view = toMyExpenseView(props.route?.params?.view);
    if (view !== 'pending') return <Screen {...props} />;
    return (
      <ScreenPasswordGate lockKey="pending-expenses">
        <Screen {...props} />
      </ScreenPasswordGate>
    );
  }
  LockedMyExpenses.displayName = `LockedPending(${Screen.displayName || Screen.name || 'Screen'})`;
  return LockedMyExpenses;
}
