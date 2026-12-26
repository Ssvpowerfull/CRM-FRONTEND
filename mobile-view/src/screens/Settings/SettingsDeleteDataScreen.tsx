import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { colors } from '../../theme/colors';
import ScreenShell, { PageSection } from '../../ui/ScreenShell';
import { EmptyState } from '../../ui/Kit';
import { WebButton, WebInput } from '../../ui/WebPrimitives';
import { apiService } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { getRoleFlags } from '../../utils/roles';

type DeleteType = { key: string; label: string; note: string; count: number };
type DeleteRecord = { id: string; title: string; detail: string };

export default function SettingsDeleteDataScreen() {
  const { user } = useAuth();
  const { isSuperAdmin } = getRoleFlags(user);
  const [types, setTypes] = useState<DeleteType[]>([]);
  const [type, setType] = useState('');
  const [records, setRecords] = useState<DeleteRecord[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [message, setMessage] = useState('');
  const [deleting, setDeleting] = useState(false);

  const current = types.find((item) => item.key === type);

  const loadTypes = async () => {
    const data = await apiService.get('/super-admin-delete/types');
    const nextTypes = Array.isArray(data?.types) ? data.types : [];
    setTypes(nextTypes);
    if (!type && nextTypes[0]) setType(nextTypes[0].key);
    return nextTypes;
  };

  const loadRecords = async (nextType = type, nextQuery = query) => {
    if (!nextType) return;
    const data = await apiService.get(`/super-admin-delete/${nextType}?q=${encodeURIComponent(nextQuery)}`);
    setRecords(Array.isArray(data?.records) ? data.records : []);
    setSelected([]);
  };

  useEffect(() => {
    if (!isSuperAdmin) return;
    loadTypes()
      .then((nextTypes) => {
        if (nextTypes[0]) return loadRecords(nextTypes[0].key, '');
        return undefined;
      })
      .catch((error: { message?: string }) => setMessage(error?.message || 'Failed to load delete data'));
  }, [isSuperAdmin]);

  useEffect(() => {
    if (!isSuperAdmin || !type) return;
    loadRecords(type, query).catch((error: { message?: string }) => setMessage(error?.message || 'Failed to load records'));
  }, [type]);

  const toggle = (id: string) => {
    setSelected((currentIds) => (currentIds.includes(id) ? currentIds.filter((item) => item !== id) : [...currentIds, id]));
  };

  const allSelected = records.length > 0 && records.every((record) => selected.includes(record.id));

  const toggleAll = () => {
    setSelected(allSelected ? [] : records.map((record) => record.id));
  };

  const handleDelete = () => {
    if (!type || selected.length === 0) {
      Alert.alert('Delete data', 'Select at least one record');
      return;
    }
    if (confirmText !== 'DELETE') {
      Alert.alert('Delete data', 'Type DELETE to confirm');
      return;
    }
    Alert.alert('Delete data', `Delete ${selected.length} selected record(s)? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          let deleted = 0;
          let firstError = '';
          try {
            const ids = [...selected];
            for (let start = 0; start < ids.length; start += 50) {
              const result = await apiService.post('/super-admin-delete', { type, ids: ids.slice(start, start + 50), confirm: 'DELETE' });
              deleted += result?.deleted || 0;
              if (!firstError && result?.errors?.[0]?.message) firstError = result.errors[0].message;
            }
            setMessage(firstError || `Deleted ${deleted}`);
            setConfirmText('');
            await loadTypes();
            await loadRecords(type, query);
          } catch (error: any) {
            const failure = error?.message || 'Delete failed';
            setMessage(deleted ? `Deleted ${deleted}. ${failure}` : failure);
            if (deleted) {
              setConfirmText('');
              await loadTypes().catch(() => undefined);
              await loadRecords(type, query).catch(() => undefined);
            }
          } finally {
            setDeleting(false);
          }
        },
      },
    ]);
  };

  if (!isSuperAdmin) {
    return (
      <ScreenShell title="Delete data">
        <EmptyState title="Access denied" message="Only Super Admin can delete company data." />
      </ScreenShell>
    );
  }

  return (
    <ScreenShell title="Delete data">
      <PageSection>
        <Text style={styles.help}>
          Super Admin only. Use this rarely. Schools are deleted by school code. Your Super Admin login stays. Type DELETE to confirm.
        </Text>
        {message ? <Text style={styles.message}>{message}</Text> : null}
        <View style={styles.types}>
          {types.map((item) => (
            <TouchableOpacity
              key={item.key}
              onPress={() => setType(item.key)}
              style={[styles.chip, item.key === type && styles.chipOn]}
            >
              <Text style={[styles.chipText, item.key === type && styles.chipTextOn]}>
                {item.label} ({item.count})
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        {current ? <Text style={styles.help}>{current.note}</Text> : null}
        <WebInput placeholder="Search" value={query} onChangeText={setQuery} />
        <WebButton title="Search" variant="outline" onPress={() => loadRecords(type, query)} />
      </PageSection>
      <PageSection>
        {records.length === 0 ? (
          <Text style={styles.help}>No records found.</Text>
        ) : (
          <>
          <TouchableOpacity onPress={toggleAll} style={styles.row}>
            <Text style={styles.check}>{allSelected ? '☑' : '☐'}</Text>
            <Text style={styles.title}>Select all ({records.length})</Text>
          </TouchableOpacity>
          {records.map((record) => (
            <TouchableOpacity key={record.id} onPress={() => toggle(record.id)} style={styles.row}>
              <Text style={styles.check}>{selected.includes(record.id) ? '☑' : '☐'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{record.title}</Text>
                {record.detail ? <Text style={styles.detail}>{record.detail}</Text> : null}
              </View>
            </TouchableOpacity>
          ))}
          </>
        )}
      </PageSection>
      <PageSection>
        <WebInput placeholder="Type DELETE to confirm" value={confirmText} onChangeText={setConfirmText} />
        <WebButton
          title={deleting ? 'Deleting…' : `Delete selected (${selected.length})`}
          onPress={handleDelete}
          disabled={deleting || selected.length === 0}
          loading={deleting}
        />
      </PageSection>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  help: { fontSize: 13, color: colors.textSecondary, lineHeight: 18, marginBottom: 8 },
  message: { fontSize: 13, color: colors.textPrimary, marginBottom: 8 },
  types: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: { borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#fff' },
  chipOn: { backgroundColor: '#0F172A', borderColor: '#0F172A' },
  chipText: { fontSize: 12, color: colors.textPrimary },
  chipTextOn: { color: '#fff' },
  row: { flexDirection: 'row', gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#EEF2F7' },
  check: { fontSize: 16, color: colors.textPrimary, width: 22 },
  title: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  detail: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
});
