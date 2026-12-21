import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import ScreenShell from '../../ui/ScreenShell';
import { Card, CardTitle, EmptyState } from '../../ui/Kit';
import { WebInput, WebSelect } from '../../ui/WebPrimitives';
import { apiService } from '../../services/api';

type Row = {
  _id: string;
  name: string;
  empCode?: string;
  role: string;
  zone?: string;
  approver: { _id: string; name: string; role?: string } | null;
  defaultApprover: string;
};

const DEFAULT = '__default__';

/** Web: /dashboard/tracking/approvers — who approves field visit / check-out reviews. */
export default function FieldApproversScreen() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await apiService.get('/field-day/approvers');
      setRows(Array.isArray(data) ? data : []);
    } catch (e: any) {
      Alert.alert('Field Approvers', e?.message || 'Could not load approvers');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const people = useMemo(() => [...rows].sort((a, b) => a.name.localeCompare(b.name)), [rows]);
  const q = search.trim().toLowerCase();
  const shown = rows.filter(
    (r) => !q || [r.name, r.empCode, r.role, r.zone].some((v) => String(v || '').toLowerCase().includes(q))
  );

  const save = async (row: Row, approverId: string) => {
    setSaving(row._id);
    try {
      const res: any = await apiService.put(
        `/field-day/approvers/${row._id}`,
        { approverId: approverId === DEFAULT ? null : approverId }
      );
      setRows((list) => list.map((r) => (r._id === row._id ? { ...r, approver: res?.attendanceApproverId || null } : r)));
    } catch (e: any) {
      Alert.alert('Field Approvers', e?.message || 'Could not save');
    } finally {
      setSaving('');
    }
  };

  return (
    <ScreenShell
      title="Field Approvers"
      subtitle="Who approves each employee's field visit requests and office / field check-out reviews. Admin and Super Admin can always approve."
      loading={loading && !refreshing}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        load();
      }}
    >
      <WebInput placeholder="Search name, Emp ID, role or zone" value={search} onChangeText={setSearch} />
      {shown.length === 0 ? <EmptyState icon="🏷️" title={loading ? 'Loading…' : 'No employees found'} /> : null}
      {shown.map((r) => (
        <Card key={r._id}>
          <CardTitle title={r.name} subtitle={[r.empCode, r.role, r.zone].filter(Boolean).join(' · ')} />
          <Text style={{ fontSize: 12, color: '#64748B', marginBottom: 4 }}>Approver</Text>
          <WebSelect
            value={r.approver?._id || DEFAULT}
            disabled={saving === r._id}
            onValueChange={(v) => save(r, v)}
            items={[
              { label: `Default (${r.defaultApprover})`, value: DEFAULT },
              ...people
                .filter((p) => p._id !== r._id)
                .map((p) => ({
                  label: `${p.name}${p.empCode ? ` (${p.empCode})` : ''}${p.role ? ` · ${p.role}` : ''}`,
                  value: p._id,
                })),
            ]}
          />
          {saving === r._id ? <Text style={{ marginTop: 6, color: '#64748B' }}>Saving…</Text> : null}
        </Card>
      ))}
      <View style={{ height: 16 }} />
    </ScreenShell>
  );
}
