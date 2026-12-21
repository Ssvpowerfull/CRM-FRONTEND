import React, { useCallback, useState } from 'react';
import { Alert, Image, Linking, Modal, Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import ScreenShell from '../../ui/ScreenShell';
import { Card, CardTitle, EmptyState, toneFor } from '../../ui/Kit';
import { WebButton, WebInput, WebLabel } from '../../ui/WebPrimitives';
import { apiService } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import PayableGpsReview from '../../components/PayableGpsReview';

const START_LABELS: Record<string, string> = { home1: 'Home 1', home2: 'Home 2', other: 'Others' };
const REVIEW: Record<string, { label: string; tone: 'warning' | 'success' | 'error' }> = {
  pending: { label: 'Waiting for review', tone: 'warning' },
  approved: { label: 'Review approved', tone: 'success' },
  rejected: { label: 'Review rejected', tone: 'error' },
};

type Person = { _id: string; name?: string; empCode?: string; role?: string; zone?: string };
type DayRow = {
  employee: Person;
  attendanceId: string;
  gpsPoints?: number;
  mode: 'office' | 'field';
  officeName?: string;
  startLocationType?: string;
  startLocationDetails?: string;
  modeChangedFrom?: string;
  modeChangedAt?: string | null;
  startTime: string;
  endTime?: string | null;
  checkoutMode?: 'office' | 'field' | null;
  reviewStatus: 'none' | 'pending' | 'approved' | 'rejected';
  reviewReason?: string;
  fieldPermission: boolean;
  missedEndDay?: boolean;
  missedCheckouts?: number;
  distanceKm: number;
  tripCount: number;
  schoolCount: number;
  schoolMinutes: number;
  travelMinutes: number;
  workingMinutes: number;
};
type Trip = {
  _id: string;
  sequence?: number;
  vehicle?: string;
  startedAt: string;
  endedAt?: string;
  distanceKm: number;
  startPoint?: { latitude: number; longitude: number } | null;
  endPoint?: { latitude: number; longitude: number } | null;
};
type Visit = {
  _id: string;
  schoolName: string;
  entryAt: string;
  exitAt?: string;
  durationMinutes?: number;
  entryLatitude: number;
  entryLongitude: number;
  exitLatitude?: number;
  exitLongitude?: number;
  exitDistanceFromEntryM?: number;
  status: 'open' | 'closed';
  schoolCode?: string;
  activityType?: string;
  activity?: { subject?: string; term?: string; level?: string; participants?: number; remarks?: string };
  missedCheckout?: boolean;
  missedReason?: string;
};
type Attendance = {
  _id: string;
  startTime: string;
  endTime?: string;
  latitude: number;
  longitude: number;
  checkoutLatitude?: number;
  checkoutLongitude?: number;
  mode?: string;
  officeName?: string;
  checkoutMode?: string;
  checkoutOfficeName?: string;
  reviewStatus?: string;
  reviewReason?: string;
  reviewRemarks?: string;
  missedEndDay?: boolean;
  missedReason?: string;
};
type Request = { _id: string; reason: string; places?: string; status: string; remarks?: string; decidedBy?: { name?: string } };
type DayDetail = {
  attendances: Attendance[];
  trips: Trip[];
  visits: Visit[];
  requests: Request[];
  summary: { distanceKm: number; schoolMinutes: number; travelMinutes: number; workingMinutes: number };
};

const todayIST = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const time = (v?: string | null) =>
  v ? new Date(v).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) : '—';
const hours = (minutes: number) => {
  const m = Math.max(0, Math.round(minutes || 0));
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
};
const openMap = (lat?: number, lng?: number) => {
  if (typeof lat === 'number' && typeof lng === 'number') Linking.openURL(`https://www.google.com/maps?q=${lat},${lng}`);
};

/** Web: /dashboard/tracking — Field Days admin list + expandable day detail. */
export default function FieldTrackingDaysScreen() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Admin' || user?.role === 'Super Admin' || !!user?.isSuperAdmin;
  const [day, setDay] = useState(todayIST());
  const [rows, setRows] = useState<DayRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [detail, setDetail] = useState<DayDetail | null>(null);
  const [gpsOpen, setGpsOpen] = useState(false);
  const [photo, setPhoto] = useState<{ title: string; src: string | null; loading: boolean } | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await apiService.get(`/field-day/days?date=${day}`);
      setRows(Array.isArray(data?.rows) ? data.rows : []);
    } catch (e: any) {
      Alert.alert('Field Days', e?.message || 'Could not load field tracking');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [day]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
      setOpen(null);
      setDetail(null);
      setGpsOpen(false);
    }, [load])
  );

  const toggle = async (employeeId: string) => {
    if (open === employeeId) {
      setOpen(null);
      setDetail(null);
      setGpsOpen(false);
      return;
    }
    setOpen(employeeId);
    setDetail(null);
    setGpsOpen(false);
    try {
      setDetail(await apiService.get(`/field-day/days/${employeeId}?date=${day}`));
    } catch (e: any) {
      Alert.alert('Field Days', e?.message || 'Could not load the day');
    }
  };

  const showPhoto = async (title: string, path: string) => {
    setPhoto({ title, src: null, loading: true });
    try {
      const res = await apiService.get(path);
      setPhoto({ title, src: res?.photo || null, loading: false });
    } catch {
      setPhoto({ title, src: null, loading: false });
    }
  };

  const q = search.trim().toLowerCase();
  const shown = rows.filter(
    (r) =>
      !q ||
      [r.employee?.name, r.employee?.empCode, r.employee?.role, r.employee?.zone].some((v) => String(v || '').toLowerCase().includes(q))
  );
  const totals = shown.reduce(
    (t, r) => ({
      km: t.km + (r.distanceKm || 0),
      schools: t.schools + (r.schoolCount || 0),
      pending: t.pending + (r.reviewStatus === 'pending' ? 1 : 0),
    }),
    { km: 0, schools: 0, pending: 0 }
  );

  return (
    <ScreenShell
      title="Field Days"
      subtitle="Office or field check-in, trips, schools with entry / exit photos, and working hours."
      loading={loading && !refreshing}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        load();
      }}
    >
      <WebLabel>Day (YYYY-MM-DD)</WebLabel>
      <WebInput value={day} onChangeText={(v) => setDay(v || todayIST())} placeholder="YYYY-MM-DD" />
      <WebLabel>Employee</WebLabel>
      <WebInput placeholder="Name, Emp ID, role or zone" value={search} onChangeText={setSearch} />
      <Text style={styles.summary}>
        {shown.length} checked in · {totals.km.toFixed(2)} km · {totals.schools} schools
        {totals.pending ? ` · ${totals.pending} waiting for review` : ''}
      </Text>

      {shown.length === 0 ? (
        <EmptyState icon="🗓️" title={loading ? 'Loading…' : 'Nobody checked in on this day'} />
      ) : (
        shown.map((r) => {
          const id = r.employee?._id;
          const isOpen = open === id;
          return (
            <Card key={r.attendanceId}>
              <TouchableOpacity onPress={() => id && toggle(id)} activeOpacity={0.8}>
                <CardTitle
                  title={r.employee?.name || '—'}
                  subtitle={[r.employee?.empCode, r.employee?.role, r.employee?.zone].filter(Boolean).join(' · ')}
                  badge={REVIEW[r.reviewStatus]?.label || 'OK'}
                  tone={REVIEW[r.reviewStatus]?.tone || toneFor('ok')}
                />
                <Text>
                  {r.mode === 'office' ? `Office${r.officeName ? `: ${r.officeName}` : ''}` : 'Field'} · In {time(r.startTime)} · Out{' '}
                  {r.endTime ? time(r.endTime) : 'Working'}
                </Text>
                {r.modeChangedFrom === 'office' ? (
                  <Text style={styles.hint}>Changed from Office at {time(r.modeChangedAt || undefined)} (approved)</Text>
                ) : r.fieldPermission ? (
                  <Text style={styles.hint}>Field visit approved</Text>
                ) : null}
                {START_LABELS[r.startLocationType || ''] ? (
                  <Text style={styles.meta}>
                    From {START_LABELS[r.startLocationType || '']}
                    {r.startLocationDetails ? `: ${r.startLocationDetails}` : ''}
                  </Text>
                ) : null}
                {r.missedEndDay ? <Text style={styles.warn}>End Day missed</Text> : null}
                {r.missedCheckouts ? <Text style={styles.warn}>{r.missedCheckouts} school check-out missed</Text> : null}
                <Text style={styles.meta}>
                  {r.tripCount} trips · {(r.distanceKm || 0).toFixed(2)} km · {r.schoolCount} schools · at schools {hours(r.schoolMinutes)} ·
                  working {hours(r.workingMinutes)}
                </Text>
              </TouchableOpacity>

              {isOpen && id ? (
                <View style={{ marginTop: 12, gap: 10 }}>
                  {isAdmin ? (
                    <>
                      <WebButton
                        title={gpsOpen ? 'Hide payable GPS review' : 'Review payable GPS'}
                        variant="outline"
                        onPress={() => setGpsOpen((v) => !v)}
                      />
                      {gpsOpen ? (
                        <PayableGpsReview
                          employeeId={id}
                          day={day}
                          rawGpsKm={r.gpsPoints ? r.distanceKm : undefined}
                        />
                      ) : null}
                    </>
                  ) : null}

                  {!detail ? (
                    <Text style={styles.meta}>Loading the day…</Text>
                  ) : (
                    <>
                      <Text style={styles.section}>Attendance</Text>
                      {detail.attendances.map((a) => (
                        <View key={a._id} style={styles.block}>
                          <Text>
                            In {time(a.startTime)} ({a.mode === 'office' ? `office${a.officeName ? `: ${a.officeName}` : ''}` : 'field'})
                          </Text>
                          <View style={styles.links}>
                            <Text style={styles.link} onPress={() => openMap(a.latitude, a.longitude)}>
                              Map
                            </Text>
                            <Text style={styles.link} onPress={() => showPhoto('Check-in photo', `/attendance/${a._id}/photo`)}>
                              Photo
                            </Text>
                          </View>
                          <Text>
                            Out {time(a.endTime)}
                            {a.checkoutMode
                              ? ` (${a.checkoutMode === 'office' ? `office${a.checkoutOfficeName ? `: ${a.checkoutOfficeName}` : ''}` : 'field'})`
                              : ''}
                          </Text>
                          {a.endTime ? (
                            <View style={styles.links}>
                              <Text style={styles.link} onPress={() => openMap(a.checkoutLatitude, a.checkoutLongitude)}>
                                Map
                              </Text>
                              <Text
                                style={styles.link}
                                onPress={() => showPhoto('Exit photo', `/attendance/${a._id}/photo?which=checkout`)}
                              >
                                Photo
                              </Text>
                            </View>
                          ) : null}
                          {a.missedEndDay ? <Text style={styles.warn}>End Day missed. Reason: {a.missedReason}</Text> : null}
                          {a.reviewStatus && a.reviewStatus !== 'none' ? (
                            <Text style={styles.warn}>
                              {REVIEW[a.reviewStatus]?.label}: {a.reviewReason}
                              {a.reviewRemarks ? ` — ${a.reviewRemarks}` : ''}
                            </Text>
                          ) : null}
                        </View>
                      ))}

                      {detail.requests.map((req) => (
                        <View key={req._id} style={styles.block}>
                          <Text>
                            Field visit request ({req.status}): {req.reason}
                            {req.places ? ` · ${req.places}` : ''}
                            {req.decidedBy?.name ? ` · by ${req.decidedBy.name}` : ''}
                            {req.remarks ? ` — ${req.remarks}` : ''}
                          </Text>
                        </View>
                      ))}

                      <Text style={styles.meta}>
                        Total {detail.summary.distanceKm.toFixed(2)} km · travelling {hours(detail.summary.travelMinutes)} · at schools{' '}
                        {hours(detail.summary.schoolMinutes)} · working {hours(detail.summary.workingMinutes)}
                      </Text>

                      <Text style={styles.section}>Trips and schools</Text>
                      {detail.trips.length === 0 && detail.visits.length === 0 ? (
                        <Text style={styles.meta}>No trips or school visits.</Text>
                      ) : null}
                      {[
                        ...detail.trips.map((t) => ({ at: t.startedAt, trip: t, visit: null as Visit | null })),
                        ...detail.visits.map((v) => ({ at: v.entryAt, trip: null as Trip | null, visit: v })),
                      ]
                        .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
                        .map(({ trip, visit }) =>
                          trip ? (
                            <View key={trip._id} style={styles.block}>
                              <Text>
                                Trip {trip.sequence || ''} ({trip.vehicle}) · {time(trip.startedAt)} –{' '}
                                {trip.endedAt ? time(trip.endedAt) : 'running'} · {(trip.distanceKm || 0).toFixed(2)} km
                              </Text>
                              <View style={styles.links}>
                                <Text style={styles.link} onPress={() => openMap(trip.startPoint?.latitude, trip.startPoint?.longitude)}>
                                  Start
                                </Text>
                                <Text style={styles.link} onPress={() => openMap(trip.endPoint?.latitude, trip.endPoint?.longitude)}>
                                  End
                                </Text>
                              </View>
                            </View>
                          ) : visit ? (
                            <View key={visit._id} style={styles.block}>
                              <Text style={{ fontWeight: '600' }}>
                                {visit.schoolName}
                                {visit.schoolCode ? ` · ${visit.schoolCode}` : ''}
                              </Text>
                              <Text>Entry {time(visit.entryAt)}</Text>
                              <View style={styles.links}>
                                <Text style={styles.link} onPress={() => openMap(visit.entryLatitude, visit.entryLongitude)}>
                                  Map
                                </Text>
                                <Text
                                  style={styles.link}
                                  onPress={() => showPhoto(`${visit.schoolName}: entry`, `/field-day/visits/${visit._id}/photo?which=entry`)}
                                >
                                  Photo
                                </Text>
                              </View>
                              <Text>Exit {visit.exitAt ? time(visit.exitAt) : 'still inside'}</Text>
                              {visit.exitAt ? (
                                <View style={styles.links}>
                                  <Text style={styles.link} onPress={() => openMap(visit.exitLatitude, visit.exitLongitude)}>
                                    Map
                                  </Text>
                                  <Text
                                    style={styles.link}
                                    onPress={() => showPhoto(`${visit.schoolName}: exit`, `/field-day/visits/${visit._id}/photo?which=exit`)}
                                  >
                                    Photo
                                  </Text>
                                </View>
                              ) : null}
                              <Text style={styles.meta}>
                                Time spent {hours(visit.durationMinutes || 0)}
                                {typeof visit.exitDistanceFromEntryM === 'number' && visit.exitDistanceFromEntryM > 300
                                  ? ` · exit photo ${visit.exitDistanceFromEntryM} m from entry`
                                  : ''}
                              </Text>
                              {visit.missedCheckout ? (
                                <Text style={styles.warn}>Check-out missed; exit time entered later. Reason: {visit.missedReason}</Text>
                              ) : null}
                              {visit.activityType ? (
                                <Text>
                                  {visit.activityType}: {[visit.activity?.subject, visit.activity?.term, visit.activity?.level].filter(Boolean).join(' · ')}
                                  {visit.activity?.participants ? ` · ${visit.activity.participants} attended` : ''}
                                  {visit.activity?.remarks ? ` · ${visit.activity.remarks}` : ''}
                                </Text>
                              ) : null}
                              {visit.activityType ? (
                                <Text
                                  style={styles.link}
                                  onPress={() =>
                                    showPhoto(`${visit.schoolName}: feedback form`, `/field-day/visits/${visit._id}/photo?which=feedback`)
                                  }
                                >
                                  Feedback form
                                </Text>
                              ) : null}
                            </View>
                          ) : null
                        )}
                    </>
                  )}
                </View>
              ) : null}
            </Card>
          );
        })
      )}

      <Modal visible={!!photo} transparent animationType="fade" onRequestClose={() => setPhoto(null)}>
        <TouchableOpacity style={styles.modalBg} activeOpacity={1} onPress={() => setPhoto(null)}>
          <View style={styles.modalCard}>
            <Text style={styles.section}>{photo?.title}</Text>
            {photo?.loading ? (
              <Text style={styles.meta}>Loading…</Text>
            ) : photo?.src ? (
              <Image source={{ uri: photo.src }} style={styles.photo} resizeMode="contain" />
            ) : (
              <Text style={styles.meta}>No photo.</Text>
            )}
            <WebButton title="Close" variant="outline" onPress={() => setPhoto(null)} />
          </View>
        </TouchableOpacity>
      </Modal>
      <View style={{ height: 16 }} />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  summary: { marginVertical: 8, color: '#334155', fontSize: 13 },
  hint: { color: '#0369A1', fontSize: 12, marginTop: 2 },
  meta: { color: '#64748B', fontSize: 12, marginTop: 4 },
  warn: { color: '#B45309', fontSize: 12, marginTop: 2 },
  section: { fontWeight: '700', color: '#14532D', marginTop: 4 },
  block: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 8, padding: 10, gap: 4 },
  links: { flexDirection: 'row', gap: 16 },
  link: { color: '#0369A1', textDecorationLine: 'underline', fontSize: 13 },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 16 },
  modalCard: { backgroundColor: '#fff', borderRadius: 12, padding: 16, maxHeight: '80%', gap: 12 },
  photo: { width: '100%', height: 360 },
});
