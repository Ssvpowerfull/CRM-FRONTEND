import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Switch, Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { WebView } from 'react-native-webview';
import ScreenShell from '../../ui/ScreenShell';
import { Card, EmptyState } from '../../ui/Kit';
import { WebButton, WebInput } from '../../ui/WebPrimitives';
import { apiService } from '../../services/api';
import { decodePolyline, type DayRoute } from '../../lib/routeMapHtml';

type Row = {
  employeeId: string;
  name?: string;
  empCode?: string;
  role?: string;
  zone?: string;
  lastUsed: string;
  lastLocation: { latitude: number; longitude: number };
  batteryLevel: number | null;
  charging: boolean | null;
  gpsStatus: 'on' | 'off';
  dayStarted: boolean;
  dayStartedAt?: string | null;
  mode?: string | null;
  startLocationType?: string;
  startLocationDetails?: string;
};

const START_LABELS: Record<string, string> = { home1: 'Home 1', home2: 'Home 2', other: 'Others' };

const ago = (v: string) => {
  const mins = Math.round((Date.now() - new Date(v).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 24 * 60) return `${Math.floor(mins / 60)} h ${mins % 60} min ago`;
  return new Date(v).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};
const time = (v?: string | null) => (v ? new Date(v).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '');

function liveMapHtml(shown: Row[], routes: DayRoute[]) {
  const pins = shown
    .filter((r) => Number.isFinite(r.lastLocation?.latitude) && Number.isFinite(r.lastLocation?.longitude))
    .map((r) => ({
      id: r.employeeId,
      name: r.name || 'Employee',
      lat: r.lastLocation.latitude,
      lng: r.lastLocation.longitude,
      on: r.gpsStatus === 'on',
    }));
  const blues: number[][][] = [];
  const oranges: number[][][] = [];
  routes.forEach((route) => {
    const gps = (route.points || [])
      .filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude))
      .map((p) => [p.latitude, p.longitude]);
    if (gps.length > 1) blues.push(gps);
    (route.legs || []).forEach((leg) => {
      const encoded = leg.road?.bike?.polyline || leg.road?.car?.polyline || '';
      if (encoded) {
        const road = decodePolyline(encoded);
        if (road.length > 1) oranges.push(road);
      }
    });
  });
  const data = JSON.stringify({ pins, blues, oranges }).replace(/</g, '\\u003c');
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>html,body,#m{height:100%;margin:0}</style></head><body><div id="m"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
var d=${data};
var map=L.map('m').setView([17.385,78.4867],6);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);
var layer=L.layerGroup().addTo(map);
var points=[];
d.blues.forEach(function(line){L.polyline(line,{color:'#1A73E8',weight:5,opacity:0.8}).addTo(layer);points=points.concat(line);});
d.oranges.forEach(function(line){L.polyline(line,{color:'#F7941D',weight:5,opacity:0.95}).addTo(layer);points=points.concat(line);});
d.pins.forEach(function(p){
  points.push([p.lat,p.lng]);
  L.circleMarker([p.lat,p.lng],{radius:9,color:'#fff',weight:2,fillColor:p.on?'#16a34a':'#dc2626',fillOpacity:0.95})
    .bindTooltip(p.name).on('click',function(){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({id:p.id}));})
    .addTo(layer);
});
if(points.length)map.fitBounds(points,{padding:[40,40],maxZoom:14});
</script></body></html>`;
}

/** Web: /dashboard/tracking/live — every employee's last GPS on a map. */
export default function LiveLocationsScreen() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [onlyStarted, setOnlyStarted] = useState(true);
  const [selected, setSelected] = useState<Row | null>(null);
  const [address, setAddress] = useState('');
  const [routes, setRoutes] = useState<DayRoute[]>([]);

  const load = useCallback(async () => {
    try {
      const data = await apiService.get('/tracking/latest');
      setRows(Array.isArray(data) ? data : []);
    } catch (e: any) {
      Alert.alert('Live Locations', e?.message || 'Failed to load locations');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      const id = setInterval(load, 2 * 60 * 1000);
      return () => clearInterval(id);
    }, [load])
  );

  const q = search.trim().toLowerCase();
  const shown = useMemo(
    () =>
      rows.filter(
        (r) =>
          (!onlyStarted || r.dayStarted) &&
          (!q || [r.name, r.empCode, r.zone, r.role].some((v) => String(v || '').toLowerCase().includes(q)))
      ),
    [rows, q, onlyStarted]
  );
  const shownKey = shown.map((r) => r.employeeId).join('|');

  useEffect(() => {
    if (!shownKey) {
      setRoutes([]);
      return;
    }
    let alive = true;
    Promise.all(shownKey.split('|').map((id) => apiService.get(`/tracking/${id}/day-route`).catch(() => null))).then(
      (list) => {
        if (alive) {
          setRoutes(list.filter((route: any) => !!route && (route.legs?.length || 0) > 0) as DayRoute[]);
        }
      }
    );
    return () => {
      alive = false;
    };
  }, [shownKey]);

  useEffect(() => {
    setAddress('');
    if (!selected) return;
    const { latitude, longitude } = selected.lastLocation;
    let alive = true;
    apiService
      .get(`/location/pincode-from-coords?lat=${latitude}&lng=${longitude}`)
      .then((res: any) => alive && setAddress([res?.town, res?.pincode].filter(Boolean).join(' - ')))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [selected]);

  const html = useMemo(() => liveMapHtml(shown, routes), [shown, routes]);
  const selectedRoute = selected ? routes.find((r) => String(r.employee?._id || '') === selected.employeeId) : undefined;

  return (
    <ScreenShell
      title="Live Locations"
      subtitle="Green pin = GPS on, red = GPS off. Blue line = travelled. Orange = shortest road."
      loading={loading && !refreshing}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        load();
      }}
    >
      <View style={styles.filters}>
        <View style={styles.switchRow}>
          <Switch value={onlyStarted} onValueChange={setOnlyStarted} />
          <Text>Day started only</Text>
        </View>
        <WebInput placeholder="Search name / code / zone" value={search} onChangeText={setSearch} />
        <WebButton title={loading ? 'Loading…' : 'Refresh'} variant="outline" disabled={loading} onPress={load} />
      </View>

      <View style={styles.map}>
        <WebView
          originWhitelist={['*']}
          source={{ html }}
          style={{ flex: 1 }}
          onMessage={(e) => {
            try {
              const id = JSON.parse(e.nativeEvent.data)?.id;
              const row = shown.find((r) => r.employeeId === id);
              if (row) setSelected(row);
            } catch {
              /* ignore */
            }
          }}
        />
      </View>

      <Card>
        {selected ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.name}>{selected.name || 'Employee'}</Text>
            <Text style={styles.meta}>{[selected.empCode, selected.role, selected.zone].filter(Boolean).join(' · ')}</Text>
            <Text style={styles.label}>Current location</Text>
            <Text>{address || 'Finding the address…'}</Text>
            <Text style={styles.meta}>
              {selected.lastLocation.latitude.toFixed(5)}, {selected.lastLocation.longitude.toFixed(5)} · {ago(selected.lastUsed)}
            </Text>
            <Text
              style={styles.link}
              onPress={() =>
                Linking.openURL(`https://www.google.com/maps?q=${selected.lastLocation.latitude},${selected.lastLocation.longitude}`)
              }
            >
              Open in Maps
            </Text>
            <Text style={styles.label}>Battery</Text>
            <Text>
              {selected.batteryLevel == null ? 'Not reported yet' : `${selected.batteryLevel}%${selected.charging ? ' (charging)' : ''}`}
            </Text>
            <Text style={styles.label}>GPS status</Text>
            <Text style={{ fontWeight: '700', color: selected.gpsStatus === 'on' ? '#15803D' : '#B91C1C' }}>
              {selected.gpsStatus === 'on' ? 'On' : 'Off'}
            </Text>
            <Text style={styles.label}>Day</Text>
            <Text>
              {selected.dayStarted
                ? `Started ${time(selected.dayStartedAt)} · ${selected.mode === 'office' ? 'Office' : 'Field'}${
                    START_LABELS[selected.startLocationType || '']
                      ? ` · from ${START_LABELS[selected.startLocationType || '']}${
                          selected.startLocationDetails ? `: ${selected.startLocationDetails}` : ''
                        }`
                      : ''
                  }`
                : 'Not started / ended'}
            </Text>
            {selectedRoute?.roadKm ? (
              <>
                <Text style={styles.label}>Shortest road</Text>
                <Text>
                  Bike {selectedRoute.roadKm.bike ?? '–'} km · Car {selectedRoute.roadKm.car ?? '–'} km
                </Text>
                <Text style={styles.meta}>Orange line on the map. GPS travelled {selectedRoute.km} km (blue line).</Text>
              </>
            ) : null}
          </View>
        ) : (
          <Text style={styles.meta}>Tap a pin on the map, or an employee below.</Text>
        )}
      </Card>

      {shown.length === 0 ? (
        <EmptyState icon="📡" title={loading ? 'Loading…' : 'No employees with a location'} />
      ) : (
        shown.map((r) => (
          <TouchableOpacity key={r.employeeId} onPress={() => setSelected(r)} style={[styles.row, selected?.employeeId === r.employeeId && styles.rowOn]}>
            <Text style={{ flex: 1 }}>{r.name || 'Employee'}</Text>
            <View style={[styles.dot, { backgroundColor: r.gpsStatus === 'on' ? '#16A34A' : '#DC2626' }]} />
          </TouchableOpacity>
        ))
      )}
      <View style={{ height: 16 }} />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  filters: { gap: 8, marginBottom: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  map: { height: 320, borderRadius: 12, overflow: 'hidden', marginBottom: 12, borderWidth: 1, borderColor: '#BBF7D0' },
  name: { fontSize: 18, fontWeight: '700', color: '#14532D' },
  meta: { fontSize: 12, color: '#64748B' },
  label: { fontSize: 11, fontWeight: '700', color: '#64748B', textTransform: 'uppercase', marginTop: 4 },
  link: { color: '#0369A1', textDecorationLine: 'underline' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  rowOn: { backgroundColor: '#E0F2FE' },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
