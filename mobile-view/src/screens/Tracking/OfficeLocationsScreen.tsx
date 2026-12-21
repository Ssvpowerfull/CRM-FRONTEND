import React, { useCallback, useState } from 'react';
import { Alert, Linking, Switch, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import ScreenShell from '../../ui/ScreenShell';
import { Card, CardTitle, EmptyState, SectionTitle } from '../../ui/Kit';
import { WebButton, WebInput, WebLabel } from '../../ui/WebPrimitives';
import { apiService } from '../../services/api';
import { getCurrentLocation } from '../../services/location';
import { useAuth } from '../../context/AuthContext';

type Office = {
  _id?: string;
  name: string;
  address: string;
  latitude: string;
  longitude: string;
  radiusM: string;
  isActive: boolean;
};

const blank = (): Office => ({ name: '', address: '', latitude: '', longitude: '', radiusM: '200', isActive: true });

function SchoolVisitDistanceCard() {
  const [radius, setRadius] = useState('');
  const [saving, setSaving] = useState(false);

  useFocusEffect(
    useCallback(() => {
      apiService
        .get('/settings/school-visit')
        .then((d: any) => setRadius(String(d?.radiusM ?? 200)))
        .catch(() => setRadius('200'));
    }, [])
  );

  const save = async () => {
    const r = Number(radius);
    if (!Number.isFinite(r) || r < 25 || r > 5000) {
      Alert.alert('School visit distance', 'Enter a distance between 25 and 5000 metres');
      return;
    }
    setSaving(true);
    try {
      const d = await apiService.put('/settings/school-visit', { radiusM: Math.round(r) });
      setRadius(String(d?.radiusM ?? Math.round(r)));
      Alert.alert('Saved', 'School visit distance saved');
    } catch (e: any) {
      Alert.alert('School visit distance', e?.message || 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardTitle
        title="School visit distance"
        subtitle="Employees can check in to a school and submit visit details only within this distance of the school's registered GPS. Only Super Admin can change this."
      />
      <WebLabel>Permitted distance (metres)</WebLabel>
      <WebInput value={radius} onChangeText={setRadius} keyboardType="number-pad" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 }}>
        {[100, 200, 300, 500].map((v) => (
          <View key={v} style={{ flexGrow: 0 }}>
            <WebButton title={`${v} m`} variant="outline" onPress={() => setRadius(String(v))} />
          </View>
        ))}
      </View>
      <WebButton title={saving ? 'Saving…' : 'Save distance'} disabled={saving || radius === ''} onPress={save} />
    </Card>
  );
}

/** Web: /dashboard/settings/offices — office geofences + school visit distance. */
export default function OfficeLocationsScreen() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'Super Admin' || !!user?.isSuperAdmin;
  const [offices, setOffices] = useState<Office[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const data: any = await apiService.get('/settings/offices');
      setOffices(
        (data?.offices || []).map((o: any) => ({
          _id: o._id,
          name: o.name || '',
          address: o.address || '',
          latitude: String(o.latitude ?? ''),
          longitude: String(o.longitude ?? ''),
          radiusM: String(o.radiusM ?? 200),
          isActive: o.isActive !== false,
        }))
      );
    } catch (e: any) {
      Alert.alert('Office Locations', e?.message || 'Could not load office locations');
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

  const update = (i: number, patch: Partial<Office>) =>
    setOffices((list) => list.map((o, idx) => (idx === i ? { ...o, ...patch } : o)));

  const useMyLocation = async (i: number) => {
    setLocating(i);
    try {
      const pos = await getCurrentLocation();
      update(i, { latitude: pos.latitude.toFixed(6), longitude: pos.longitude.toFixed(6) });
    } catch (e: any) {
      Alert.alert('Location', e?.message || 'Allow location access to use your current location');
    } finally {
      setLocating(null);
    }
  };

  const save = async () => {
    for (const o of offices) {
      if (!o.name.trim()) {
        Alert.alert('Office Locations', 'Every office needs a name');
        return;
      }
      if (!Number.isFinite(Number(o.latitude)) || !Number.isFinite(Number(o.longitude)) || o.latitude === '' || o.longitude === '') {
        Alert.alert('Office Locations', `${o.name}: enter the latitude and longitude`);
        return;
      }
    }
    setSaving(true);
    try {
      const data: any = await apiService.put('/settings/offices', {
        offices: offices.map((o) => ({
          ...(o._id ? { _id: o._id } : {}),
          name: o.name.trim(),
          address: o.address.trim(),
          latitude: Number(o.latitude),
          longitude: Number(o.longitude),
          radiusM: Number(o.radiusM) || 200,
          isActive: o.isActive,
        })),
      });
      setOffices((list) => list.map((o, i) => ({ ...o, _id: data?.offices?.[i]?._id || o._id })));
      Alert.alert('Saved', 'Office locations saved');
    } catch (e: any) {
      Alert.alert('Office Locations', e?.message || 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenShell
      title="Office Locations"
      subtitle="Check-in within an office radius is an office day; anywhere else is a field day."
      loading={loading && !refreshing}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        load();
      }}
    >
      {isSuperAdmin ? <SchoolVisitDistanceCard /> : null}

      <SectionTitle>Offices</SectionTitle>
      {offices.length === 0 && !loading ? (
        <EmptyState icon="🏢" title="No offices yet" message="Until one is added, every check-in counts as a field day." />
      ) : null}

      {offices.map((o, i) => (
        <Card key={o._id || `new-${i}`}>
          <WebLabel>Office name *</WebLabel>
          <WebInput value={o.name} onChangeText={(v) => update(i, { name: v })} />
          <WebLabel>Radius (metres)</WebLabel>
          <WebInput value={o.radiusM} keyboardType="number-pad" onChangeText={(v) => update(i, { radiusM: v })} />
          <WebLabel>Address</WebLabel>
          <WebInput value={o.address} onChangeText={(v) => update(i, { address: v })} />
          <WebLabel>Latitude *</WebLabel>
          <WebInput value={o.latitude} keyboardType="decimal-pad" onChangeText={(v) => update(i, { latitude: v })} />
          <WebLabel>Longitude *</WebLabel>
          <WebInput value={o.longitude} keyboardType="decimal-pad" onChangeText={(v) => update(i, { longitude: v })} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 8 }}>
            <Switch value={o.isActive} onValueChange={(v) => update(i, { isActive: v })} />
            <Text>Active</Text>
          </View>
          <WebButton
            title={locating === i ? 'Locating…' : 'Use my location'}
            variant="outline"
            disabled={locating === i}
            onPress={() => useMyLocation(i)}
          />
          {o.latitude && o.longitude ? (
            <Text
              style={{ color: '#0369A1', textDecorationLine: 'underline', marginTop: 8 }}
              onPress={() => Linking.openURL(`https://www.google.com/maps?q=${o.latitude},${o.longitude}`)}
            >
              Check on map
            </Text>
          ) : null}
          <View style={{ marginTop: 8 }}>
            <WebButton
              title="Remove"
              variant="destructive"
              onPress={() => setOffices((list) => list.filter((_, idx) => idx !== i))}
            />
          </View>
        </Card>
      ))}

      <WebButton title="Add office" variant="outline" onPress={() => setOffices((list) => [...list, blank()])} />
      <View style={{ height: 8 }} />
      <WebButton title={saving ? 'Saving…' : 'Save'} disabled={saving} onPress={save} />
      <View style={{ height: 24 }} />
    </ScreenShell>
  );
}
