import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { apiService } from '../services/api';
import { colors } from '../theme/colors';
import { WebInput } from '../ui/WebPrimitives';
import { showConfirm } from '../utils/showAlert';

const date = (v?: string) => (v ? new Date(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const money = (n?: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const day = (v?: string) => (v ? new Date(v).toISOString().slice(0, 10) : '');

/** Called after a change: the message to show, and the deal record id when that record was deleted. */
export type RecordChanged = (message: string, deletedDealId?: string) => void | Promise<void>;

const SCHOOL_FIELDS: Array<{ key: string; label: string; kind?: 'number' | 'digits' }> = [
  { key: 'school_name', label: 'School name' },
  { key: 'school_type', label: 'School type' },
  { key: 'contact_person', label: 'Contact person' },
  { key: 'contact_person2', label: 'Contact person 2' },
  { key: 'contact_mobile2', label: 'Contact mobile 2', kind: 'digits' },
  { key: 'email', label: 'Email' },
  { key: 'address', label: 'Address' },
  { key: 'location', label: 'Location / Town' },
  { key: 'area', label: 'Area' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'pincode', label: 'Pincode', kind: 'digits' },
  { key: 'zone', label: 'Zone' },
  { key: 'cluster', label: 'Cluster' },
  { key: 'strength', label: 'Strength', kind: 'number' },
  { key: 'branches', label: 'Branches', kind: 'number' },
  { key: 'average_fee', label: 'Average fee', kind: 'number' },
  { key: 'remarks', label: 'Remarks' },
];

const fieldValue = (lead: Record<string, any>, key: string) =>
  String((key === 'location' ? lead.location || lead.town : lead[key]) ?? '');

/** Super Admin edits the school's details; the server saves them on every record of the school. */
export function SchoolInfoForm({ lead, schoolId, onSaved, onCancel }: { lead: Record<string, any>; schoolId: string; onSaved: () => Promise<void>; onCancel: () => void }) {
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(SCHOOL_FIELDS.map((f) => [f.key, fieldValue(lead, f.key)])));
  const [zones, setZones] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiService
      .get('/zones')
      .then((list) => setZones((Array.isArray(list) ? list : []).map((z: any) => String(z?.name || '').trim()).filter(Boolean)))
      .catch(() => setZones([]));
  }, []);

  const changes = Object.fromEntries(SCHOOL_FIELDS.filter((f) => draft[f.key].trim() !== fieldValue(lead, f.key).trim()).map((f) => [f.key, draft[f.key].trim()]));
  const zoneOptions = draft.zone && !zones.includes(draft.zone) ? [draft.zone, ...zones] : zones;
  const canSave = Object.keys(changes).length > 0 && !!draft.school_name.trim();

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await apiService.put(`/school-records/school/${schoolId}`, changes);
      await onSaved();
    } catch (e: any) {
      setError(e?.message || 'Could not save the school details');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.form}>
      {SCHOOL_FIELDS.map((f) =>
        f.key === 'zone' ? (
          <View key={f.key}>
            <Text style={styles.label}>Zone</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {zoneOptions.map((z) => (
                <TouchableOpacity key={z} style={[styles.chip, draft.zone === z && styles.chipOn]} onPress={() => setDraft({ ...draft, zone: draft.zone === z ? '' : z })}>
                  <Text style={[styles.chipText, draft.zone === z && styles.chipTextOn]}>{z}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        ) : (
          <Field
            key={f.key}
            label={f.label}
            value={draft[f.key]}
            keyboardType={f.kind === 'number' ? 'decimal-pad' : f.kind === 'digits' ? 'number-pad' : undefined}
            onChange={(text) =>
              setDraft({ ...draft, [f.key]: f.kind === 'number' ? text.replace(/[^\d.]/g, '') : f.kind === 'digits' ? text.replace(/\D/g, '') : text })
            }
          />
        ),
      )}
      <Text style={styles.muted}>Saved on every deal record and lead of this school.</Text>
      <FormButtons busy={busy} canSave={canSave} onSave={save} onCancel={onCancel} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

type ProductDraft = { product_name: string; quantity: string; unit_price: string };

/** One deal record; Super Admin can edit its fin year, dates, products and amount, or delete it. */
export function DealRecordRow({ order, canEdit, onChanged }: { order: any; canEdit: boolean; onChanged: RecordChanged }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [year, setYear] = useState('');
  const [statusDate, setStatusDate] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [rows, setRows] = useState<ProductDraft[]>([]);
  const [amount, setAmount] = useState('');

  const products = (order.products || []) as any[];
  const sub = [
    order.year ? `Fin year ${order.year}` : '',
    products.map((p) => (p.quantity ? `${p.product_name} × ${p.quantity}` : p.product_name)).filter(Boolean).join(', '),
    order.total_amount ? money(order.total_amount) : '',
    date(order.createdAt),
    order.actual_delivery_date ? `Delivered ${date(order.actual_delivery_date)}` : '',
  ].filter(Boolean).join(' · ');

  const startEdit = () => {
    setYear(order.year || '');
    setStatusDate(day(order.createdAt));
    setDeliveryDate(day(order.actual_delivery_date));
    setRows(products.map((p) => ({ product_name: p.product_name || '', quantity: String(p.quantity ?? 0), unit_price: String(p.unit_price ?? 0) })));
    setAmount(String(order.total_amount ?? 0));
    setError('');
    setEditing(true);
  };

  const changeRows = (next: ProductDraft[]) => {
    setRows(next);
    setAmount(String(next.reduce((sum, r) => sum + Number(r.quantity || 0) * Number(r.unit_price || 0), 0)));
  };
  const setRow = (index: number, patch: Partial<ProductDraft>) => changeRows(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await apiService.put(`/school-records/deals/${order._id}`, {
        year: year.trim(),
        status_date: statusDate.trim(),
        delivery_date: deliveryDate.trim(),
        products: rows.map((r) => ({ product_name: r.product_name.trim(), quantity: Number(r.quantity || 0), unit_price: Number(r.unit_price || 0) })),
        total_amount: Number(amount || 0),
      });
      setEditing(false);
      await onChanged('Deal record saved.');
    } catch (e: any) {
      setError(e?.message || 'Could not save the deal record');
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    showConfirm(
      'Delete deal record',
      `Delete this deal record${order.year ? ` (${order.year})` : ''}? Its DCs and the payments recorded against them are deleted too. If it is the school's last deal record, the school is kept and becomes a Lead again.`,
      async () => {
        setBusy(true);
        setError('');
        try {
          const res = await apiService.delete(`/school-records/deals/${order._id}`);
          const dcs = res?.dcsDeleted ? ` ${res.dcsDeleted} DC(s) deleted with it.` : '';
          await onChanged(
            res?.deleted
              ? `Deal record deleted.${dcs}${res.schoolNowLead ? ' The school has no DC left, so it is a Lead again.' : ''}`
              : `This was the school's last deal record, so it was kept and the school is a Lead again.${dcs}`,
            res?.deleted ? order._id : undefined,
          );
        } catch (e: any) {
          setError(e?.message || 'Could not delete the deal record');
        } finally {
          setBusy(false);
        }
      },
      'Delete',
    );

  return (
    <View style={styles.line}>
      <RowHead main={`${order.dc_code || 'Deal'} · ${order.status || ''}`} canEdit={canEdit && !editing} busy={busy} onEdit={startEdit} onDelete={remove} />
      {sub ? <Text style={styles.muted}>{sub}</Text> : null}
      {editing ? (
        <View style={styles.form}>
          <Field label="Fin year" value={year} onChange={setYear} placeholder="2025-26" />
          <Field label="Status date" value={statusDate} onChange={setStatusDate} placeholder="YYYY-MM-DD" />
          <Field label="Delivery date" value={deliveryDate} onChange={setDeliveryDate} placeholder="YYYY-MM-DD (blank = none)" />
          <Text style={styles.label}>Products (quantity × price)</Text>
          {rows.map((r, i) => (
            <View key={i} style={styles.productRow}>
              <View style={{ flex: 2 }}>
                <WebInput value={r.product_name} onChangeText={(t) => setRow(i, { product_name: t })} placeholder="Product" />
              </View>
              <View style={{ flex: 1 }}>
                <WebInput value={r.quantity} onChangeText={(t) => setRow(i, { quantity: t.replace(/[^\d]/g, '') })} keyboardType="number-pad" placeholder="Qty" />
              </View>
              <View style={{ flex: 1 }}>
                <WebInput value={r.unit_price} onChangeText={(t) => setRow(i, { unit_price: t.replace(/[^\d.]/g, '') })} keyboardType="decimal-pad" placeholder="₹" />
              </View>
              <TouchableOpacity onPress={() => changeRows(rows.filter((_, j) => j !== i))}>
                <Text style={styles.danger}>✕</Text>
              </TouchableOpacity>
            </View>
          ))}
          <TouchableOpacity onPress={() => changeRows([...rows, { product_name: '', quantity: '0', unit_price: '0' }])}>
            <Text style={styles.link}>+ Add product</Text>
          </TouchableOpacity>
          <Field label="Amount (₹)" value={amount} onChange={(t) => setAmount(t.replace(/[^\d.]/g, ''))} keyboardType="decimal-pad" />
          <FormButtons busy={busy} canSave={!!year.trim() && !!statusDate.trim()} onSave={save} onCancel={() => setEditing(false)} />
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

/** One DC; Super Admin can edit its code, status and dates, or delete it. */
export function DcRecordRow({ dc, canEdit, statuses, onChanged }: { dc: any; canEdit: boolean; statuses: string[]; onChanged: RecordChanged }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const [status, setStatus] = useState('');
  const [dcDate, setDcDate] = useState('');
  const [deliveredDate, setDeliveredDate] = useState('');

  const sub = [
    dc.product ? `${dc.product}${dc.requestedQuantity ? ` × ${dc.requestedQuantity}` : ''}` : '',
    `DC date ${date(dc.dcDate || dc.createdAt)}`,
    dc.deliveredAt ? `Delivered ${date(dc.deliveredAt)}` : '',
  ].filter(Boolean).join(' · ');

  const startEdit = () => {
    setCode(dc.dc_code || '');
    setStatus(dc.status || '');
    setDcDate(day(dc.dcDate));
    setDeliveredDate(day(dc.deliveredAt));
    setError('');
    setEditing(true);
  };

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await apiService.put(`/school-records/dcs/${dc._id}`, {
        dc_code: code.trim(),
        status,
        dc_date: dcDate.trim(),
        delivered_date: deliveredDate.trim(),
      });
      setEditing(false);
      await onChanged('DC saved.');
    } catch (e: any) {
      setError(e?.message || 'Could not save the DC');
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    showConfirm(
      'Delete DC',
      `Delete DC ${dc.dc_code || ''}? Payments recorded against it are deleted too. If the school has no DC left, it becomes a Lead again.`,
      async () => {
        setBusy(true);
        setError('');
        try {
          const res = await apiService.delete(`/school-records/dcs/${dc._id}`);
          await onChanged(`DC deleted.${res?.schoolNowLead ? ' The school has no DC left, so it is a Lead again.' : ''}`);
        } catch (e: any) {
          setError(e?.message || 'Could not delete the DC');
        } finally {
          setBusy(false);
        }
      },
      'Delete',
    );

  const options = statuses.includes(status) || !status ? statuses : [status, ...statuses];

  return (
    <View style={styles.line}>
      <RowHead main={`${dc.dc_code || 'DC'} · ${dc.status || ''}`} canEdit={canEdit && !editing} busy={busy} onEdit={startEdit} onDelete={remove} />
      {sub ? <Text style={styles.muted}>{sub}</Text> : null}
      {editing ? (
        <View style={styles.form}>
          <Field label="DC code" value={code} onChange={setCode} />
          <Text style={styles.label}>Status</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {options.map((s) => (
              <TouchableOpacity key={s} style={[styles.chip, status === s && styles.chipOn]} onPress={() => setStatus(s)}>
                <Text style={[styles.chipText, status === s && styles.chipTextOn]}>{s.replace(/_/g, ' ')}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <Field label="DC date" value={dcDate} onChange={setDcDate} placeholder="YYYY-MM-DD (blank = none)" />
          <Field label="Delivered date" value={deliveredDate} onChange={setDeliveredDate} placeholder="YYYY-MM-DD (blank = none)" />
          <FormButtons busy={busy} canSave={!!code.trim() && !!status} onSave={save} onCancel={() => setEditing(false)} />
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

function RowHead({ main, canEdit, busy, onEdit, onDelete }: { main: string; canEdit: boolean; busy: boolean; onEdit: () => void; onDelete: () => void }) {
  return (
    <View style={styles.head}>
      <Text style={styles.lineMain}>{main}</Text>
      {canEdit ? (
        <View style={styles.buttons}>
          <TouchableOpacity disabled={busy} onPress={onEdit} style={styles.smallButton}>
            <Text style={styles.link}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity disabled={busy} onPress={onDelete} style={[styles.smallButton, styles.dangerButton]}>
            <Text style={styles.danger}>{busy ? '…' : 'Delete'}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

function Field({ label, value, onChange, placeholder, keyboardType }: { label: string; value: string; onChange: (text: string) => void; placeholder?: string; keyboardType?: 'decimal-pad' | 'number-pad' }) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <WebInput value={value} onChangeText={onChange} placeholder={placeholder} keyboardType={keyboardType} autoCapitalize="none" />
    </View>
  );
}

function FormButtons({ busy, canSave, onSave, onCancel }: { busy: boolean; canSave: boolean; onSave: () => void; onCancel: () => void }) {
  return (
    <View style={styles.buttons}>
      <TouchableOpacity disabled={busy || !canSave} onPress={onSave} style={[styles.saveButton, (busy || !canSave) && { opacity: 0.5 }]}>
        <Text style={styles.saveText}>{busy ? 'Saving…' : 'Save'}</Text>
      </TouchableOpacity>
      <TouchableOpacity disabled={busy} onPress={onCancel} style={styles.smallButton}>
        <Text style={styles.link}>Cancel</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  lineMain: { flex: 1, fontSize: 13, fontWeight: '600', color: colors.textPrimary },
  muted: { fontSize: 12, color: colors.textSecondary },
  buttons: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  smallButton: { borderWidth: 1, borderColor: colors.borderLight, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  dangerButton: { borderColor: '#FECACA' },
  link: { color: colors.primary, fontWeight: '700', fontSize: 12 },
  danger: { color: colors.error, fontWeight: '700', fontSize: 12 },
  form: { marginTop: 6, gap: 6, padding: 8, borderRadius: 8, borderWidth: 1, borderColor: '#BAE6FD', backgroundColor: '#F0F9FF' },
  label: { fontSize: 12, color: colors.textSecondary },
  productRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: colors.backgroundLight },
  chipOn: { backgroundColor: colors.primary },
  chipText: { fontSize: 12, color: colors.textPrimary },
  chipTextOn: { color: '#fff', fontWeight: '700' },
  saveButton: { backgroundColor: colors.primary, borderRadius: 6, paddingHorizontal: 14, paddingVertical: 6 },
  saveText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  error: { color: colors.error, fontSize: 12, marginTop: 4 },
});
