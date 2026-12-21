import React, { useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { apiService } from '../services/api';
import { payableDayLines, type GpsInterval, type LegacyVehicle, type PayableDay } from '../lib/payableTravel';
import { WebButton, WebInput, WebSelect } from '../ui/WebPrimitives';
import DayRouteCard from './DayRouteCard';

const localInput = (value: string) => {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
};

/** Web: PayableGpsReview — admin GPS / payable review for one employee day. */
export default function PayableGpsReview({
  employeeId,
  day,
  rawGpsKm,
}: {
  employeeId: string;
  day: string;
  rawGpsKm?: number;
}) {
  const [route, setRoute] = useState<PayableDay>();
  const [message, setMessage] = useState('');
  const [revision, refresh] = useState(0);

  useEffect(() => {
    let live = true;
    setRoute(undefined);
    apiService
      .get(`/field-day/payable-route?date=${encodeURIComponent(day)}&employeeId=${encodeURIComponent(employeeId)}`)
      .then((value: PayableDay) => {
        if (live) setRoute(value);
      })
      .catch((error: Error) => {
        if (live) setMessage(error.message || 'Could not load payable route');
      });
    return () => {
      live = false;
    };
  }, [employeeId, day, revision]);

  if (route?.status === 'unavailable') return null;

  return (
    <View style={{ gap: 8, marginVertical: 8 }}>
      <Text style={{ fontWeight: '700', color: '#14532D' }}>Payable route and GPS review</Text>
      <DayRouteCard employeeId={employeeId} date={day} title="Actual GPS trace" />
      {message ? <Text style={{ color: '#B91C1C' }}>{message}</Text> : null}
      {route ? payableDayLines(route, rawGpsKm).map((line, i) => <Text key={i}>{line}</Text>) : null}
      {route?.sessions
        ?.filter((session) => session.endAt)
        .map((session) => (
          <ReviewSession
            key={`${session.id}:${session.reviewedAt || ''}`}
            session={session}
            legacyLegs={route.legs.filter((leg) => leg.attendanceId === session.id && leg.legacyReviewEligible)}
            onSaved={() => {
              setMessage('GPS review saved.');
              refresh((n) => n + 1);
            }}
          />
        ))}
    </View>
  );
}

function ReviewSession({
  session,
  legacyLegs,
  onSaved,
}: {
  session: NonNullable<PayableDay['sessions']>[number];
  legacyLegs: PayableDay['legs'];
  onSaved: () => void;
}) {
  const [intervals, setIntervals] = useState<GpsInterval[]>(() =>
    session.personalIntervals.map((entry) => ({
      startAt: localInput(entry.startAt),
      endAt: localInput(entry.endAt),
    }))
  );
  const [legacyVehicles, setLegacyVehicles] = useState(session.legacyVehicles ?? []);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (intervals.some((row) => [row.startAt, row.endAt].some((value) => !/(?:Z|[+-]\d{2}:\d{2})$/i.test(value)))) {
      Alert.alert('GPS review', 'Include an explicit time zone on each interval.');
      return;
    }
    setBusy(true);
    try {
      await apiService.put(`/field-day/payable-route/${session.id}/gps-review`, {
        personalIntervals: intervals,
        legacyVehicles,
      });
      onSaved();
    } catch (error: any) {
      Alert.alert('GPS review', error?.message || 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 6, padding: 10, borderWidth: 1, borderColor: '#BBF7D0', borderRadius: 8, backgroundColor: '#fff' }}>
      <Text>
        Session {new Date(session.startAt).toLocaleString()} · {session.reviewedAt ? 'Reviewed' : 'Unreviewed'}
      </Text>
      <Text style={{ fontSize: 12, color: '#64748B' }}>
        Check the raw GPS trace first. Record every personal interval with an explicit time zone, such as +05:30.
      </Text>
      {legacyLegs.map(
        ({ visitId, schoolName }) =>
          visitId && (
            <WebSelect
              key={visitId}
              disabled={busy}
              label={`${schoolName || 'School'} verified travel mode`}
              items={[
                { label: 'Keep pending', value: 'pending' },
                { label: 'Bike', value: 'Bike' },
                { label: 'Car', value: 'Car' },
              ]}
              value={legacyVehicles.find((row) => row.visitId === visitId)?.vehicle ?? 'pending'}
              onValueChange={(vehicle) => {
                const remaining = legacyVehicles.filter((row) => row.visitId !== visitId);
                setLegacyVehicles(vehicle === 'Bike' || vehicle === 'Car' ? [...remaining, { visitId, vehicle }] : remaining);
              }}
            />
          )
      )}
      {intervals.map((entry, i) => (
        <View key={i} style={{ gap: 4 }}>
          {(['startAt', 'endAt'] as const).map((key) => (
            <WebInput
              key={key}
              value={entry[key]}
              placeholder={key === 'startAt' ? 'Personal interval start' : 'Personal interval end'}
              onChangeText={(text) => setIntervals(intervals.map((row, n) => (n === i ? { ...row, [key]: text } : row)))}
            />
          ))}
          <WebButton title="Remove interval" variant="outline" onPress={() => setIntervals(intervals.filter((_, n) => n !== i))} />
        </View>
      ))}
      <WebButton title="Add personal interval" variant="outline" onPress={() => setIntervals([...intervals, { startAt: '', endAt: '' }])} />
      <WebButton title="Confirm reviewed GPS" disabled={busy} onPress={save} />
    </View>
  );
}
