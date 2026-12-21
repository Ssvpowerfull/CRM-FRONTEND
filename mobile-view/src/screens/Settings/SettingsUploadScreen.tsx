import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import ScreenShell, { PageSection } from '../../ui/ScreenShell';
import { EmptyState } from '../../ui/Kit';
import { useAuth } from '../../context/AuthContext';
import { getRoleFlags } from '../../utils/roles';

/**
 * Go-live Excel import runs on web only (Super Admin → Settings → Go-live data import).
 * The APK no longer archives dashboard upload files.
 */
export default function SettingsUploadScreen() {
  const { user } = useAuth();
  const { isAdmin, isSuperAdmin } = getRoleFlags(user);
  const allowed = isAdmin || isSuperAdmin;

  return (
    <ScreenShell title="Go-live import">
      <PageSection>
        {allowed ? (
          <View style={styles.box}>
            <Text style={styles.title}>Use the web dashboard</Text>
            <Text style={styles.body}>
              Fresh go-live data import (departments, zones, clusters, employees, and related sheets) is
              Super Admin–only on the web app under Settings → Go-live data import. Import order is
              enforced there; incomplete fields can be edited later. Old uploaded file history has been
              removed.
            </Text>
          </View>
        ) : (
          <EmptyState title="Access denied" message="Admin privileges required." />
        )}
      </PageSection>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.backgroundLight,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  title: {
    ...typography.heading.h3,
    color: colors.textPrimary,
    marginBottom: 8,
  },
  body: {
    ...typography.body.medium,
    color: colors.textSecondary,
  },
});
