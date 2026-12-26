import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { apiService } from '../services/api';
import { colors } from '../theme/colors';
import SchoolLocation from './SchoolLocation';
import { useAuth } from '../context/AuthContext';
import { WebInput } from '../ui/WebPrimitives';
import { showAlert } from '../utils/showAlert';
import { sanitizePhoneDigits } from '../utils/phone';
import { DcRecordRow, DealRecordRow, SchoolInfoForm } from './SchoolRecordEditors';

export type Overview = {
  lead: Record<string, any>;
  orders: any[];
  dcs: any[];
  payments: any[];
  visits: any[];
  returns: any[];
  trainings: any[];
  services: any[];
  checkIns?: any[];
};

const date = (v?: string) => (v ? new Date(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const money = (n?: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

/** All of one school's information, shown inside the school's card in My Schools. */
export type OverviewSection = 'details' | 'deals' | 'dcs' | 'payments' | 'returns' | 'trainings' | 'visits';

export default function SchoolOverview({
  leadId,
  onEdit,
  only,
  data: given,
  onRecordsChanged,
}: {
  leadId: string;
  onEdit?: () => void;
  only?: OverviewSection;
  /** Already-loaded overview (School page); skips the fetch. */
  data?: Overview | null;
  /** After Super Admin edits or deletes a deal record or DC; a caller that passed data reloads it here. */
  onRecordsChanged?: (change: { schoolCode: string; message: string }) => void;
}) {
  const show = (key: OverviewSection) => !only || only === key;
  const { user } = useAuth();
  const superAdmin = user?.role === 'Super Admin' || user?.isSuperAdmin === true;
  const [schoolId, setSchoolId] = useState(leadId);
  const [dcStatuses, setDcStatuses] = useState<string[]>([]);
  const [editingInfo, setEditingInfo] = useState(false);
  const [loaded, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const [oldCodeDraft, setOldCodeDraft] = useState('');
  const [codeDraft, setCodeDraft] = useState('');
  const [mobileDraft, setMobileDraft] = useState('');
  const [savingCode, setSavingCode] = useState(false);
  const [savedSchool, setSavedSchool] = useState<{ school_code: string; old_school_code: string; contact_mobile: string } | null>(null);
  const data = given || loaded;

  const fillDrafts = (lead: Record<string, any> | undefined) => {
    setOldCodeDraft(String(lead?.old_school_code || ''));
    setCodeDraft(String(lead?.school_code || ''));
    setMobileDraft(String(lead?.contact_mobile || ''));
  };

  useEffect(() => {
    setSchoolId(leadId);
    if (given) return undefined;
    let alive = true;
    apiService
      .get(`/leads/${leadId}/overview`)
      .then((res) => {
        if (!alive) return;
        setData(res);
        fillDrafts(res?.lead);
      })
      .catch((e: any) => alive && setError(e?.message || 'Could not load the school'));
    return () => {
      alive = false;
    };
  }, [leadId, given]);

  useEffect(() => {
    if (!given?.lead) return;
    fillDrafts({
      ...given.lead,
      school_code: savedSchool?.school_code ?? given.lead.school_code,
      old_school_code: savedSchool?.old_school_code ?? given.lead.old_school_code,
      contact_mobile: savedSchool?.contact_mobile ?? given.lead.contact_mobile,
    });
  }, [given, savedSchool]);

  const editsRecords = superAdmin && (show('deals') || show('dcs'));
  useEffect(() => {
    if (!editsRecords) return;
    apiService
      .get('/school-records/dc-statuses')
      .then((list) => setDcStatuses(Array.isArray(list) ? list : []))
      .catch(() => setDcStatuses([]));
  }, [editsRecords]);

  /** Reloads after a deal record or DC changed; a deleted deal record that opened this card hands over to another one. */
  const recordsChanged = async (message: string, deletedDealId?: string) => {
    const schoolCode = String(data?.lead?.school_code || '');
    if (!given) {
      let id = schoolId;
      if (deletedDealId && deletedDealId === schoolId) {
        id = data?.orders.find((o) => o._id !== deletedDealId)?._id || schoolId;
        setSchoolId(id);
      }
      try {
        const res = await apiService.get(`/leads/${id}/overview`);
        setData(res);
        fillDrafts(res?.lead);
      } catch (e: any) {
        setError(e?.message || 'Could not load the school');
      }
    }
    showAlert('School', message);
    onRecordsChanged?.({ schoolCode, message });
  };

  if (error) return <Text style={styles.error}>{error}</Text>;
  if (!data) return <ActivityIndicator color={colors.primary} style={{ marginVertical: 12 }} />;

  const l: Record<string, any> = {
    ...data.lead,
    school_code: savedSchool?.school_code ?? data.lead.school_code,
    old_school_code: savedSchool?.old_school_code ?? data.lead.old_school_code,
    contact_mobile: savedSchool?.contact_mobile ?? data.lead.contact_mobile,
  };
  const details: [string, any][] = [
    ...(superAdmin
      ? []
      : ([
          ['Old school code', l.old_school_code || '—'],
          ['New school code', l.school_code || '—'],
        ] as [string, any][])),
    ['School type', l.school_type],
    ['Contact person', l.contact_person],
    ...(superAdmin ? [] : ([['Contact mobile', l.contact_mobile]] as [string, any][])),
    ['Contact person 2', l.contact_person2],
    ['Contact mobile 2', l.contact_mobile2],
    ['Email', l.email],
    ['Address', l.address],
    ['Location / Town', l.location || l.town],
    ['Pincode', l.pincode],
    ['Zone', l.zone],
    ['Cluster', l.cluster],
    ['Strength', l.strength],
    ['Branches', l.branches],
    ['Average fee', l.average_fee],
    ['Status', l.status],
    ['Priority', l.priority],
    ['Follow-up', l.follow_up_date ? date(l.follow_up_date) : ''],
    ['Created by', l.createdBy?.name],
    ['Managed by', l.managed_by?.name],
    ['Remarks', l.remarks],
  ];
  /** Only what Super Admin changed; the mobile is optional so the codes can be saved on their own. */
  const identityChanges: Record<string, string> = {};
  if (oldCodeDraft.trim() !== String(l.old_school_code || '').toUpperCase()) identityChanges.old_school_code = oldCodeDraft.trim();
  if (codeDraft.trim() !== String(l.school_code || '').toUpperCase()) identityChanges.school_code = codeDraft.trim();
  if (mobileDraft.trim() && mobileDraft.trim() !== String(l.contact_mobile || '')) identityChanges.contact_mobile = mobileDraft.trim();

  return (
    <View style={styles.wrap}>
      {show('details') ? (
      <Section title="School details">
        {details
          .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
          .map(([k, v]) => {
            const phone = /mobile/i.test(k);
            return (
              <View key={k} style={styles.row}>
                <Text style={styles.key}>{k}</Text>
                {phone ? (
                  <TouchableOpacity onPress={() => Linking.openURL(`tel:${v}`)} style={{ flex: 1 }}>
                    <Text style={[styles.value, styles.link]}>{String(v)}</Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={styles.value}>{String(v)}</Text>
                )}
              </View>
            );
          })}
        <SchoolLocation schoolCode={l.school_code} schoolName={l.school_name} />
        {superAdmin ? (
          <View style={{ marginTop: 8, gap: 6 }}>
            <Text style={styles.key}>Old school code</Text>
            <WebInput value={oldCodeDraft} onChangeText={(text) => setOldCodeDraft(text.toUpperCase())} placeholder="—" autoCapitalize="characters" />
            <Text style={styles.key}>New school code</Text>
            <WebInput value={codeDraft} onChangeText={(text) => setCodeDraft(text.toUpperCase())} placeholder="Not generated" autoCapitalize="characters" />
            <Text style={styles.key}>Mobile number</Text>
            <WebInput value={mobileDraft} onChangeText={(text) => setMobileDraft(sanitizePhoneDigits(text))} placeholder="10 to 15 digits" keyboardType="phone-pad" />
            <TouchableOpacity
              disabled={savingCode || !Object.keys(identityChanges).length || (!!l.school_code && !codeDraft.trim())}
              style={(savingCode || !Object.keys(identityChanges).length) ? { opacity: 0.5 } : undefined}
              onPress={async () => {
                setSavingCode(true);
                try {
                  const saved = await apiService.put(`/dc-orders/${schoolId}/school-code`, identityChanges);
                  const next = {
                    school_code: String(saved?.school_code || ''),
                    old_school_code: String(saved?.old_school_code || ''),
                    contact_mobile: String(saved?.contact_mobile || mobileDraft.trim()),
                  };
                  setSavedSchool(next);
                  fillDrafts(next);
                  setData((current) => (current ? { ...current, lead: { ...current.lead, ...next } } : current));
                  onRecordsChanged?.({ schoolCode: next.school_code, message: 'School code saved.' });
                } catch (e: any) {
                  showAlert('School', e?.message || 'Could not save the school');
                } finally {
                  setSavingCode(false);
                }
              }}
            >
              <Text style={styles.action}>{savingCode ? 'Saving…' : 'Save'}</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        {superAdmin && editingInfo ? (
          <SchoolInfoForm
            lead={l}
            schoolId={schoolId}
            onCancel={() => setEditingInfo(false)}
            onSaved={async () => {
              setEditingInfo(false);
              await recordsChanged('School details saved on every record of this school.');
            }}
          />
        ) : null}
        {superAdmin && !editingInfo ? (
          <TouchableOpacity onPress={() => setEditingInfo(true)}>
            <Text style={styles.action}>Edit school info ›</Text>
          </TouchableOpacity>
        ) : null}
        {onEdit ? (
          <TouchableOpacity onPress={onEdit}>
            <Text style={styles.action}>Edit / Follow up ›</Text>
          </TouchableOpacity>
        ) : null}
      </Section>
      ) : null}

      {show('deals') ? (
      <Section title={`Deals / POs (${data.orders.length})`}>
        {data.orders.map((o) => (
          <DealRecordRow key={o._id} order={o} canEdit={superAdmin} onChanged={recordsChanged} />
        ))}
      </Section>
      ) : null}

      {show('dcs') ? (
      <Section title={`DCs / Material & Kits (${data.dcs.length})`}>
        {data.dcs.map((d) => (
          <DcRecordRow key={d._id} dc={d} canEdit={superAdmin} statuses={dcStatuses} onChanged={recordsChanged} />
        ))}
      </Section>
      ) : null}

      {show('payments') ? (
      <Section title={`Payments (${data.payments.length})`}>
        {data.payments.map((p) => (
          <Line key={p._id} main={`${money(p.amount)} · ${p.status || ''}`} sub={[p.paymentMethod, date(p.paymentDate || p.createdAt)].filter(Boolean).join(' · ')} />
        ))}
      </Section>
      ) : null}

      {show('visits') ? (
      <Section title={`Visits (${data.visits.length})`}>
        {data.visits.map((v) => (
          <Line
            key={v._id}
            main={`${date(v.visitDate)} · ${v.category || 'Visit'}${v.outcome ? ` · ${v.outcome}` : ''}`}
            sub={[v.executiveId?.name, v.remarks].filter(Boolean).join(' · ')}
          />
        ))}
      </Section>
      ) : null}

      {show('returns') ? (
      <Section title={`Returns (${data.returns.length})`}>
        {data.returns.map((r) => (
          <Line key={r._id} main={`Return #${r.returnNumber} · ${r.status || ''}`} sub={date(r.createdAt)} />
        ))}
      </Section>
      ) : null}

      {show('trainings') ? (
      <Section title={`Trainings & Services (${data.trainings.length + data.services.length})`}>
        {data.trainings.map((t) => (
          <Line key={t._id} main={`Training · ${t.subject} · ${t.status}`} sub={[t.term, date(t.trainingDate)].filter(Boolean).join(' · ')} />
        ))}
        {data.services.map((s) => (
          <Line key={s._id} main={`Service · ${s.subject} · ${s.status}`} sub={[s.term, date(s.serviceDate)].filter(Boolean).join(' · ')} />
        ))}
      </Section>
      ) : null}
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const empty = React.Children.toArray(children).length === 0;
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {empty ? <Text style={styles.muted}>None yet</Text> : children}
    </View>
  );
}

function Line({ main, sub }: { main: string; sub?: string }) {
  return (
    <View style={styles.line}>
      <Text style={styles.lineMain}>{main}</Text>
      {sub ? <Text style={styles.muted}>{sub}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 8, backgroundColor: '#F8FAFC', borderRadius: 10, padding: 10, gap: 12 },
  section: { gap: 4 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: colors.primary, marginBottom: 2 },
  row: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  key: { width: 120, fontSize: 13, color: colors.textSecondary },
  value: { flex: 1, fontSize: 13, color: colors.textPrimary },
  link: { color: '#2563EB' },
  action: { color: colors.primary, fontWeight: '700', marginTop: 6 },
  line: { paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  lineMain: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
  muted: { fontSize: 12, color: colors.textSecondary },
  error: { color: colors.error, marginTop: 8 },
});
