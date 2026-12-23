import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, spacing } from '../theme/colors';
import { apiService } from '../services/api';
import { WebInput, WebButton, WebLabel } from '../ui/WebPrimitives';

const STATUS_KEYS = [
  'Lead',
  'PO Dropped',
  'DC Dropped',
  'Ever Clients',
  'Client for Renewal',
  'Renewed',
] as const;

type StatusKey = (typeof STATUS_KEYS)[number];
type Range = { from: string; to: string };
type Setting = {
  applied?: boolean;
  currentYear: string;
  ranges: Record<StatusKey, Range>;
};

function emptyRanges(): Record<StatusKey, Range> {
  return Object.fromEntries(STATUS_KEYS.map((status) => [status, { from: '', to: '' }])) as Record<StatusKey, Range>;
}

function errMsg(e: any, fallback: string) {
  return e?.response?.data?.message || e?.message || fallback;
}

export default function FinancialYearCard({
  canSave,
  onMessage,
}: {
  canSave: boolean;
  onMessage?: (type: 'success' | 'error', message: string) => void;
}) {
  const [setting, setSetting] = useState<Setting>({ applied: false, currentYear: '', ranges: emptyRanges() });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data: Setting = await apiService.get('/financial-year');
        if (cancelled) return;
        setSetting({
          applied: !!data?.applied,
          currentYear: data?.currentYear || '',
          ranges: { ...emptyRanges(), ...(data?.ranges || {}) },
        });
      } catch (e: any) {
        if (!cancelled) onMessage?.('error', errMsg(e, 'Failed to load financial year'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Load once when the Roles screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setRange = (status: StatusKey, field: 'from' | 'to', value: string) => {
    setSetting((prev) => ({
      ...prev,
      ranges: { ...prev.ranges, [status]: { ...prev.ranges[status], [field]: value } },
    }));
  };

  const save = async () => {
    setSaving(true);
    try {
      const saved: Setting = await apiService.put('/financial-year', {
        currentYear: setting.currentYear.trim(),
        ranges: setting.ranges,
      });
      setSetting({
        applied: true,
        currentYear: saved.currentYear,
        ranges: { ...emptyRanges(), ...(saved.ranges || {}) },
      });
      onMessage?.('success', 'Financial year saved. School lists now use these dates.');
    } catch (e: any) {
      onMessage?.('error', errMsg(e, 'Failed to save financial year'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Financial Year</Text>
      <Text style={styles.help}>
        School status date decides the year. A status dated inside its from–to window belongs to this financial year.
        Until Super Admin saves, lists keep April–March.
      </Text>
      {!canSave ? (
        <Text style={styles.note}>Admin can view this setting. Only Super Admin can save it.</Text>
      ) : null}
      {!loading && !setting.applied ? (
        <Text style={styles.warn}>Not saved yet. Prefill uses the current academic year and this India month.</Text>
      ) : null}
      {loading ? (
        <Text style={styles.note}>Loading financial year…</Text>
      ) : (
        <>
          <WebLabel>Financial year</WebLabel>
          <WebInput
            value={setting.currentYear}
            onChangeText={(v) => setSetting((prev) => ({ ...prev, currentYear: v }))}
            placeholder="2026-27"
            editable={canSave}
            autoCapitalize="none"
          />
          {STATUS_KEYS.map((status) => (
            <View key={status} style={styles.status}>
              <Text style={styles.statusTitle}>{status}</Text>
              <WebLabel>From date</WebLabel>
              <WebInput
                value={setting.ranges[status]?.from || ''}
                onChangeText={(v) => setRange(status, 'from', v)}
                placeholder="YYYY-MM-DD"
                editable={canSave}
                autoCapitalize="none"
              />
              <WebLabel>To date</WebLabel>
              <WebInput
                value={setting.ranges[status]?.to || ''}
                onChangeText={(v) => setRange(status, 'to', v)}
                placeholder="YYYY-MM-DD"
                editable={canSave}
                autoCapitalize="none"
              />
            </View>
          ))}
          {canSave ? (
            <WebButton title={saving ? 'Saving…' : 'Save financial year'} onPress={save} disabled={saving} loading={saving} />
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.backgroundLight,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EEF2F7',
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  title: { fontSize: 17, fontWeight: '700', color: colors.textPrimary, marginBottom: 6 },
  help: { fontSize: 13, color: colors.textSecondary, lineHeight: 18, marginBottom: 8 },
  note: { fontSize: 13, color: colors.textTertiary, marginBottom: 8 },
  warn: { fontSize: 13, color: colors.warning, marginBottom: 8 },
  status: {
    borderWidth: 1,
    borderColor: '#EEF2F7',
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
  },
  statusTitle: { fontSize: 15, fontWeight: '600', color: colors.textPrimary, marginBottom: 8 },
});
