import React, { useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { apiService } from '../services/api';
import { WebButton, WebInput } from '../ui/WebPrimitives';

type Point = { latitude: number; longitude: number };
type Anchors = { fixedStart: Point | null; home: Point | null };
const keys = ['fixedStart', 'home'] as const;

/** Web: PayableAnchorsEditor — fixed start / return home for payable route. */
export default function PayableAnchorsEditor({ employeeId }: { employeeId: string }) {
  const endpoint = `/field-day/payable-route-anchors/${employeeId}`;
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState<string[]>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!open) return;
    let live = true;
    apiService
      .get(endpoint)
      .then((anchors: Anchors) => {
        if (live) {
          setFields(keys.flatMap((key) => [String(anchors[key]?.latitude ?? ''), String(anchors[key]?.longitude ?? '')]));
          setMessage('');
        }
      })
      .catch((error: Error) => {
        if (live) setMessage(error.message || 'Could not load anchors');
      });
    return () => {
      live = false;
    };
  }, [endpoint, open]);

  const save = async () => {
    if (!fields) return;
    setBusy(true);
    try {
      const body = Object.fromEntries(
        keys.map((key, i) => {
          const [lat, lng] = fields.slice(i * 2, i * 2 + 2).map((text) => text.trim());
          if (!lat && !lng) return [key, null];
          if (!lat || !lng || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) {
            throw new Error('Enter both coordinates or clear both.');
          }
          return [key, { latitude: Number(lat), longitude: Number(lng) }];
        })
      );
      await apiService.put(endpoint, body);
      setMessage('Saved for the next Start Day.');
    } catch (error: any) {
      setMessage(error?.message || 'Could not save anchors.');
      Alert.alert('Payable route', error?.message || 'Could not save anchors.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 8 }}>
      <WebButton title={open ? 'Close anchors' : 'Payable-route anchors'} variant="outline" onPress={() => setOpen(!open)} />
      {open ? (
        <>
          {fields
            ? keys.map((key, i) => (
                <View key={key} style={{ gap: 4 }}>
                  <Text style={{ fontWeight: '600', color: '#14532D' }}>{key === 'fixedStart' ? 'Fixed start' : 'Return home'}</Text>
                  {(['Latitude', 'Longitude'] as const).map((label, j) => (
                    <WebInput
                      key={label}
                      placeholder={label}
                      value={fields[i * 2 + j]}
                      keyboardType="decimal-pad"
                      onChangeText={(text) => setFields(fields.map((value, n) => (n === i * 2 + j ? text : value)))}
                    />
                  ))}
                </View>
              ))
            : null}
          {fields ? <WebButton title={busy ? 'Saving…' : 'Save anchors'} disabled={busy} onPress={save} /> : null}
          {message ? <Text style={{ color: '#166534', fontSize: 13 }}>{message}</Text> : null}
        </>
      ) : null}
    </View>
  );
}
