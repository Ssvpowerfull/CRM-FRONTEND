import React from 'react';
import { Text, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import ScreenShell from '../ui/ScreenShell';
import { colors, spacing } from '../theme/colors';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'WebFeatureStub'>;

/**
 * Menu items that exist on the website but do not have a dedicated APK screen yet.
 * Visibility matches the web sidebar; the work itself stays on the website.
 */
export default function WebFeatureStubScreen({ route }: Props) {
  const title = route.params?.title || 'Website feature';
  const webPath = route.params?.webPath;

  return (
    <ScreenShell title={title} subtitle="Available on the website">
      <View style={styles.card}>
        <Text style={styles.heading}>{title}</Text>
        <Text style={styles.body}>
          This option is shown so the app menu matches the website. Open it on the web app to use it.
        </Text>
        {webPath ? <Text style={styles.path}>{webPath}</Text> : null}
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.backgroundLight,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  heading: { fontSize: 18, fontWeight: '700', color: '#14532D', marginBottom: 8 },
  body: { fontSize: 14, lineHeight: 20, color: '#166534' },
  path: { marginTop: 12, fontSize: 12, color: '#64748B' },
});
