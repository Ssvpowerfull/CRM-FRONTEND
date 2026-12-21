import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Linking, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import ScreenShell from '../../ui/ScreenShell';
import { Card, CardTitle, EmptyState } from '../../ui/Kit';
import { WebButton, WebInput } from '../../ui/WebPrimitives';
import { apiService } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import PayableAnchorsEditor from '../../components/PayableAnchorsEditor';

type Home = {
  latitude?: number;
  longitude?: number;
  address?: string;
  radiusM?: number;
  source?: string;
  approx?: boolean;
  setAt?: string;
};
type Employee = {
  _id: string;
  name?: string;
  empCode?: string;
  role?: string;
  zone?: string;
  homeLocations?: { home1?: Home; home2?: Home };
};
type Key = 'home1' | 'home2';
const LABELS: Record<Key, string> = {
  home1: 'Home 1 (address at joining)',
  home2: 'Home 2 (work location)',
};

const sourceLabel = (h: Home) => {
  if (h.source === 'admin') return 'set by Admin';
  if (h.source === 'address') {
    return h.approx
      ? 'from employee address (approximate until first Start Day)'
      : 'from employee address, confirmed at Start Day';
  }
  return 'from first Start Day';
};

/** Web: /dashboard/tracking/homes — Home 1 / Home 2 geofences + payable anchors. */
export default function HomeLocationsScreen() {
  const { user } = useAuth();
  const canEditAnchors = user?.role === 'Admin' || user?.role === 'Super Admin' || !!user?.isSuperAdmin;
  const [rows, setRows] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<{ id: string; home: Key } | null>(null);
  const [form, setForm] = useState({ latitude: '', longitude: '', address: '', radiusM: '200' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await apiService.get('/field-day/home-locations');
      setRows(Array.isArray(data) ? data : []);
    } catch (e: any) {
      Alert.alert('Home Locations', e?.message || 'Failed to load');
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

  const q = search.trim().toLowerCase();
  const shown = useMemo(
    () => rows.filter((r) => !q || [r.name, r.empCode, r.zone, r.role].some((v) => String(v || '').toLowerCase().includes(q))),
    [rows, q]
  );

  const edit = (row: Employee, home: Key) => {
    const h = row.homeLocations?.[home] || {};
    setEditing({ id: row._id, home });
    setForm({
      latitude: h.latitude != null ? String(h.latitude) : '',
      longitude: h.longitude != null ? String(h.longitude) : '',
      address: h.address || '',
      radiusM: String(h.radiusM || 200),
    });
  };

  const save = async (clear = false) => {
    if (!editing) return;
    if (!clear && (!form.latitude.trim() || !form.longitude.trim())) {
      Alert.alert('Home Locations', 'Enter the latitude and longitude');
      return;
    }
    setSaving(true);
    try {
      await apiService.put(`/field-day/home-locations/${editing.id}`, clear
        ? { home: editing.home, latitude: null }
        : {
            home: editing.home,
            latitude: form.latitude,
            longitude: form.longitude,
            address: form.address,
            radiusM: form.radiusM,
          });
      Alert.alert('Saved', clear ? 'Cleared. It is saved again from the next Start Day.' : 'Saved');
      setEditing(null);
      await load();
    } catch (e: any) {
      Alert.alert('Home Locations', e?.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const homeBlock = (row: Employee, home: Key) => {
    const h = row.homeLocations?.[home];
    const open = editing?.id === row._id && editing.home === home;
    return (
      <View style={{ marginTop: 10, gap: 4 }}>
        <Text style={{ fontWeight: '600', color: '#14532D' }}>{LABELS[home]}</Text>
        {h?.latitude != null ? (
          <>
            <Text>{h.address || `${h.latitude.toFixed(5)}, ${h.longitude?.toFixed(5)}`}</Text>
            <Text style={{ fontSize: 12, color: '#64748B' }}>
              {h.radiusM || 300} m · {sourceLabel(h)}
            </Text>
            <Text
              style={{ color: '#0369A1', textDecorationLine: 'underline' }}
              onPress={() => Linking.openURL(`https://www.google.com/maps?q=${h.latitude},${h.longitude}`)}
            >
              Map
            </Text>
          </>
        ) : (
          <Text style={{ color: '#64748B' }}>Not saved (taken at first Start Day)</Text>
        )}
        {!open ? (
          <WebButton title={h?.latitude != null ? 'Change' : 'Set'} variant="outline" onPress={() => edit(row, home)} />
        ) : null}
      </View>
    );
  };

  return (
    <ScreenShell
      title="Home Locations"
      subtitle="Employees start a field day from Home 1, Home 2 (within the radius) or Others with the hotel / address."
      loading={loading && !refreshing}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        load();
      }}
    >
      <WebInput placeholder="Search name / code / zone" value={search} onChangeText={setSearch} />

      {editing ? (
        <Card>
          <CardTitle
            title={`${rows.find((r) => r._id === editing.id)?.name || 'Employee'}: ${LABELS[editing.home]}`}
          />
          <WebInput placeholder="Latitude" value={form.latitude} keyboardType="decimal-pad" onChangeText={(v) => setForm({ ...form, latitude: v })} />
          <WebInput placeholder="Longitude" value={form.longitude} keyboardType="decimal-pad" onChangeText={(v) => setForm({ ...form, longitude: v })} />
          <WebInput placeholder="Address" value={form.address} onChangeText={(v) => setForm({ ...form, address: v })} />
          <WebInput placeholder="Radius (m)" value={form.radiusM} keyboardType="number-pad" onChangeText={(v) => setForm({ ...form, radiusM: v })} />
          <View style={{ gap: 8, marginTop: 8 }}>
            <WebButton title={saving ? 'Saving…' : 'Save'} disabled={saving} onPress={() => save(false)} />
            <WebButton title="Clear" variant="outline" disabled={saving} onPress={() => save(true)} />
            <WebButton title="Cancel" variant="outline" onPress={() => setEditing(null)} />
          </View>
        </Card>
      ) : null}

      {shown.length === 0 ? <EmptyState icon="🏠" title={loading ? 'Loading…' : 'No employees found'} /> : null}
      {shown.map((r) => (
        <Card key={r._id}>
          <CardTitle title={r.name || '—'} subtitle={[r.empCode, r.role, r.zone].filter(Boolean).join(' · ')} />
          {homeBlock(r, 'home1')}
          {homeBlock(r, 'home2')}
          {canEditAnchors ? (
            <View style={{ marginTop: 12 }}>
              <PayableAnchorsEditor employeeId={r._id} />
            </View>
          ) : null}
        </Card>
      ))}
      <View style={{ height: 16 }} />
    </ScreenShell>
  );
}
