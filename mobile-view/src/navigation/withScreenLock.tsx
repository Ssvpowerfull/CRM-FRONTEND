import React from 'react';
import ScreenPasswordGate from '../components/ScreenPasswordGate';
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
