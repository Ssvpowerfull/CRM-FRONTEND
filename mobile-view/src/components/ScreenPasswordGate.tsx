import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import ScreenShell from '../ui/ScreenShell';
import { colors, spacing } from '../theme/colors';
import { useAuth } from '../context/AuthContext';
import {
  hydrateScreenUnlocks,
  isScreenUnlocked,
  passwordMatches,
  screenLockTitle,
  unlockScreen,
  type ScreenLockKey,
} from '../lib/screenPassword';

export default function ScreenPasswordGate({
  lockKey,
  children,
}: {
  lockKey: ScreenLockKey;
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const userId = user?._id || '';
  const [ready, setReady] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setReady(false);
    hydrateScreenUnlocks(userId).then(() => {
      if (!active) return;
      setUnlocked(isScreenUnlocked(lockKey));
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, [userId, lockKey]);

  if (!ready) {
    return (
      <ScreenShell title={screenLockTitle(lockKey)}>
        <Text style={styles.help}>Checking access…</Text>
      </ScreenShell>
    );
  }
  if (unlocked) return <>{children}</>;

  const submit = () => {
    if (!passwordMatches(password)) {
      setError('Wrong password. This screen stays locked.');
      setPassword('');
      return;
    }
    void unlockScreen(userId, lockKey).then(() => setUnlocked(true));
  };

  return (
    <ScreenShell title={screenLockTitle(lockKey)}>
      <View style={styles.card}>
        <Text style={styles.help}>Enter the password to open this screen.</Text>
        <TextInput
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            if (error) setError('');
          }}
          placeholder="Password"
          placeholderTextColor={colors.textMuted}
          secureTextEntry
          autoCapitalize="characters"
          autoCorrect={false}
          style={styles.input}
          onSubmitEditing={submit}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <TouchableOpacity style={styles.button} onPress={submit}>
          <Text style={styles.buttonText}>Unlock</Text>
        </TouchableOpacity>
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.backgroundLight,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: 12,
  },
  help: { fontSize: 14, color: colors.textSecondary },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.textPrimary,
    backgroundColor: colors.background,
  },
  error: { color: colors.error, fontSize: 13 },
  button: {
    backgroundColor: colors.primaryDark,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  buttonText: { color: colors.textLight, fontWeight: '700', fontSize: 15 },
});
