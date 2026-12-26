'use client'

import { Fragment, useEffect, useState } from 'react'
import Link from 'next/link'
import { apiRequest } from '@/lib/api'
import { getCurrentUser } from '@/lib/auth'
import { isSuperAdmin } from '@/lib/permissions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type Overview = {
  lead: Record<string, any>
  orders: any[]
  dcs: any[]
  payments: any[]
  visits: any[]
  returns: any[]
  trainings: any[]
  services: any[]
}

const date = (v?: string) => (v ? new Date(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')
const money = (n?: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`
const day = (v?: string) => (v ? new Date(v).toISOString().slice(0, 10) : '')
const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)

type RecordChange = { schoolCode: string; message: string }

/** Everything about one school: details, deals, DCs, payments, visits, returns, trainings and services.
 *  leadId may also be a client's deal or DC id (My Clients). */
export default function SchoolOverview({
  leadId,
  onSchoolCodeSaved,
  onSchoolSaved,
  onRecordsChanged,
  notice = '',
}: {
  leadId: string
  onSchoolCodeSaved?: (code: string) => void
  onSchoolSaved?: (saved: { school_code: string; old_school_code: string; contact_mobile: string }) => void
  /** After Super Admin edits or deletes a deal record or DC, so the list can refresh the school's status. */
  onRecordsChanged?: (change: RecordChange) => void
  notice?: string
}) {
  const [schoolId, setSchoolId] = useState(leadId)
  const [data, setData] = useState<Overview | null>(null)
  const [error, setError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [oldCodeDraft, setOldCodeDraft] = useState('')
  const [codeDraft, setCodeDraft] = useState('')
  const [mobileDraft, setMobileDraft] = useState('')
  const [savingCode, setSavingCode] = useState(false)
  const [localNotice, setLocalNotice] = useState('')
  const [editingInfo, setEditingInfo] = useState(false)
  const [dcStatuses, setDcStatuses] = useState<string[]>([])
  const superAdmin = isSuperAdmin(getCurrentUser() as any)

  const fillDrafts = (lead: Record<string, any> | undefined) => {
    setOldCodeDraft(String(lead?.old_school_code || ''))
    setCodeDraft(String(lead?.school_code || ''))
    setMobileDraft(String(lead?.contact_mobile || ''))
  }

  const load = (id = schoolId) =>
    apiRequest<Overview>(`/leads/${id}/overview`)
      .then((res) => {
        setData(res)
        fillDrafts(res.lead)
      })
      .catch((e) => setError(errorText(e, 'Could not load the school')))

  useEffect(() => {
    let alive = true
    setSchoolId(leadId)
    apiRequest<Overview>(`/leads/${leadId}/overview`)
      .then((res) => {
        if (!alive) return
        setData(res)
        fillDrafts(res.lead)
      })
      .catch((e) => alive && setError(errorText(e, 'Could not load the school')))
    return () => {
      alive = false
    }
  }, [leadId])

  useEffect(() => {
    if (!superAdmin) return
    apiRequest<string[]>('/school-records/dc-statuses')
      .then((list) => setDcStatuses(Array.isArray(list) ? list : []))
      .catch(() => setDcStatuses([]))
  }, [superAdmin])

  /** Reloads after a deal record or DC changed; a deleted deal record that opened this panel hands over to another one. */
  const recordsChanged = async (message: string, deletedDealId?: string) => {
    const schoolCode = String(data?.lead.school_code || '')
    let id = schoolId
    if (deletedDealId && deletedDealId === schoolId) {
      id = data?.orders.find((o) => o._id !== deletedDealId)?._id || schoolId
      setSchoolId(id)
    }
    await load(id)
    if (onRecordsChanged) onRecordsChanged({ schoolCode, message })
    else setLocalNotice(message)
  }

  if (error) return <p className="text-red-600">{error}</p>
  if (!data) return <p className="text-neutral-500">Loading…</p>

  const l = data.lead
  const shownNotice = notice || localNotice
  /** Only what Super Admin changed; the mobile is optional so the codes can be saved on their own. */
  const identityChanges: Record<string, string> = {}
  if (oldCodeDraft.trim() !== String(l.old_school_code || '').toUpperCase()) identityChanges.old_school_code = oldCodeDraft.trim()
  if (codeDraft.trim() !== String(l.school_code || '').toUpperCase()) identityChanges.school_code = codeDraft.trim()
  if (mobileDraft.trim() && mobileDraft.trim() !== String(l.contact_mobile || '')) identityChanges.contact_mobile = mobileDraft.trim()
  const details: [string, unknown][] = [
    ...(superAdmin
      ? []
      : [
          ['Old school code', l.old_school_code || '—'] as [string, unknown],
          ['New school code', l.school_code || '—'] as [string, unknown],
        ]),
    ['School type', l.school_type],
    ['Contact person', l.contact_person],
    ...(superAdmin ? [] : [['Contact mobile', l.contact_mobile] as [string, unknown]]),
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
    ['Follow-up', l.follow_up_date ? date(l.follow_up_date) : ''],
    ['Created by', l.createdBy?.name],
    ['Managed by', l.managed_by?.name],
    ['Remarks', l.remarks],
  ]

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Section title="School details">
        <dl className="grid grid-cols-[140px_1fr] gap-x-3 gap-y-1">
          {details
            .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
            .map(([k, v]) => (
              <Fragment key={k}>
                <dt className="text-neutral-500">{k}</dt>
                <dd className="text-neutral-900">{String(v)}</dd>
              </Fragment>
            ))}
        </dl>
        {superAdmin ? (
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <label className="text-sm text-neutral-600">
              Old school code
              <Input className="mt-1 w-44 bg-white" value={oldCodeDraft} onChange={(e) => setOldCodeDraft(e.target.value.toUpperCase())} placeholder="—" />
            </label>
            <label className="text-sm text-neutral-600">
              New school code
              <Input className="mt-1 w-44 bg-white" value={codeDraft} onChange={(e) => setCodeDraft(e.target.value.toUpperCase())} placeholder="Not generated" />
            </label>
            <label className="text-sm text-neutral-600">
              Mobile number
              <Input className="mt-1 w-44 bg-white" value={mobileDraft} onChange={(e) => setMobileDraft(e.target.value.replace(/\D/g, '').slice(0, 15))} placeholder="10 to 15 digits" inputMode="numeric" />
            </label>
            <Button
              type="button"
              size="sm"
              disabled={savingCode || !Object.keys(identityChanges).length || (!!l.school_code && !codeDraft.trim())}
              onClick={async () => {
                setSavingCode(true)
                try {
                  const saved = await apiRequest<{ school_code?: string; old_school_code?: string; contact_mobile?: string }>(`/dc-orders/${schoolId}/school-code`, {
                    method: 'PUT',
                    body: JSON.stringify(identityChanges),
                  })
                  setSaveError('')
                  await load()
                  const next = {
                    school_code: saved.school_code || '',
                    old_school_code: saved.old_school_code || '',
                    contact_mobile: saved.contact_mobile || mobileDraft.trim(),
                  }
                  onSchoolSaved?.(next)
                  if (next.school_code) onSchoolCodeSaved?.(next.school_code)
                } catch (e) {
                  setSaveError(e instanceof Error ? e.message : 'Could not save the school')
                } finally {
                  setSavingCode(false)
                }
              }}
            >
              {savingCode ? 'Saving…' : 'Save'}
            </Button>
            {saveError ? <p className="w-full text-sm text-red-600">{saveError}</p> : null}
          </div>
        ) : null}
        {superAdmin && editingInfo ? (
          <SchoolInfoForm
            lead={l}
            schoolId={schoolId}
            onCancel={() => setEditingInfo(false)}
            onSaved={async () => {
              setEditingInfo(false)
              await recordsChanged('School details saved on every record of this school.')
            }}
          />
        ) : null}
        <div className="mt-2 flex flex-wrap gap-4">
          {superAdmin && !editingInfo ? (
            <button type="button" className="text-sky-700 underline" onClick={() => setEditingInfo(true)}>
              Edit school info
            </button>
          ) : null}
          <Link className="inline-block text-sky-700 underline" href="/dashboard/leads/followup">
            Edit / follow up
          </Link>
        </div>
      </Section>
      {shownNotice ? <p className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 md:col-span-2">{shownNotice}</p> : null}
      <Section title={`Deals (${data.orders.length})`}>
        {data.orders.map((o) => (
          <DealRecord key={o._id} order={o} canEdit={superAdmin} onChanged={recordsChanged} />
        ))}
      </Section>
      <Section title={`DCs / Material & Kits (${data.dcs.length})`}>
        {data.dcs.map((d) => (
          <DcRecord key={d._id} dc={d} canEdit={superAdmin} statuses={dcStatuses} onChanged={recordsChanged} />
        ))}
      </Section>
      <Section title={`Payments (${data.payments.length})`}>
        {data.payments.map((p) => (
          <Line key={p._id} main={`${money(p.amount)} · ${p.status || ''}`} sub={[p.paymentMethod, date(p.paymentDate || p.createdAt)].filter(Boolean).join(' · ')} />
        ))}
      </Section>
      <Section title={`Visits (${data.visits.length})`}>
        {data.visits.map((v) => (
          <Line key={v._id} main={`${date(v.visitDate)} · ${v.category || 'Visit'}${v.outcome ? ` · ${v.outcome}` : ''}`} sub={[v.executiveId?.name, v.remarks].filter(Boolean).join(' · ')} />
        ))}
      </Section>
      <Section title={`Returns (${data.returns.length})`}>
        {data.returns.map((r) => (
          <Line key={r._id} main={`Return #${r.returnNumber} · ${r.status || ''}`} sub={date(r.createdAt)} />
        ))}
      </Section>
      <Section title={`Trainings & Services (${data.trainings.length + data.services.length})`}>
        {data.trainings.map((t) => (
          <Line key={t._id} main={`Training · ${t.subject} · ${t.status}`} sub={[t.term, date(t.trainingDate)].filter(Boolean).join(' · ')} />
        ))}
        {data.services.map((s) => (
          <Line key={s._id} main={`Service · ${s.subject} · ${s.status}`} sub={[s.term, date(s.serviceDate)].filter(Boolean).join(' · ')} />
        ))}
      </Section>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const empty = Array.isArray(children) ? children.flat().length === 0 : !children
  return (
    <div className="rounded border bg-white p-3">
      <h3 className="mb-2 font-semibold text-sky-800">{title}</h3>
      {empty ? <p className="text-neutral-500">None yet</p> : children}
    </div>
  )
}

function Line({ main, sub, actions }: { main: string; sub?: string; actions?: React.ReactNode }) {
  return (
    <div className="border-b py-1 last:border-0">
      <div className="flex items-start justify-between gap-2">
        <div className="font-medium text-neutral-900">{main}</div>
        {actions ? <div className="flex shrink-0 gap-1">{actions}</div> : null}
      </div>
      {sub ? <div className="text-xs text-neutral-500">{sub}</div> : null}
    </div>
  )
}

const cell = 'h-8 w-full rounded-md border bg-white px-2 text-sm'
const field = `mt-1 ${cell}`

function RecordButtons({ busy, onEdit, onDelete }: { busy: boolean; onEdit: () => void; onDelete: () => void }) {
  return (
    <>
      <button type="button" disabled={busy} onClick={onEdit} className="rounded border px-2 py-0.5 text-xs text-sky-700 hover:bg-sky-50 disabled:opacity-50">
        Edit
      </button>
      <button type="button" disabled={busy} onClick={onDelete} className="rounded border border-red-200 px-2 py-0.5 text-xs text-red-700 hover:bg-red-50 disabled:opacity-50">
        {busy ? '…' : 'Delete'}
      </button>
    </>
  )
}

const SCHOOL_FIELDS: Array<{ key: string; label: string; numeric?: boolean; wide?: boolean }> = [
  { key: 'school_name', label: 'School name', wide: true },
  { key: 'school_type', label: 'School type' },
  { key: 'contact_person', label: 'Contact person' },
  { key: 'contact_person2', label: 'Contact person 2' },
  { key: 'contact_mobile2', label: 'Contact mobile 2' },
  { key: 'email', label: 'Email' },
  { key: 'address', label: 'Address', wide: true },
  { key: 'location', label: 'Location / Town' },
  { key: 'area', label: 'Area' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'pincode', label: 'Pincode' },
  { key: 'zone', label: 'Zone' },
  { key: 'cluster', label: 'Cluster' },
  { key: 'strength', label: 'Strength', numeric: true },
  { key: 'branches', label: 'Branches', numeric: true },
  { key: 'average_fee', label: 'Average fee', numeric: true },
  { key: 'remarks', label: 'Remarks', wide: true },
]

const fieldValue = (lead: Record<string, any>, key: string) =>
  String((key === 'location' ? lead.location || lead.town : lead[key]) ?? '')

/** Super Admin edits the school's details; the server saves them on every record of the school. */
function SchoolInfoForm({ lead, schoolId, onSaved, onCancel }: { lead: Record<string, any>; schoolId: string; onSaved: () => Promise<void>; onCancel: () => void }) {
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(SCHOOL_FIELDS.map((f) => [f.key, fieldValue(lead, f.key)])))
  const [zones, setZones] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    apiRequest<Array<{ name?: string }>>('/zones')
      .then((list) => setZones((Array.isArray(list) ? list : []).map((z) => String(z.name || '').trim()).filter(Boolean)))
      .catch(() => setZones([]))
  }, [])

  const changes = Object.fromEntries(SCHOOL_FIELDS.filter((f) => draft[f.key].trim() !== fieldValue(lead, f.key).trim()).map((f) => [f.key, draft[f.key].trim()]))
  const zoneOptions = draft.zone && !zones.includes(draft.zone) ? [draft.zone, ...zones] : zones

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await apiRequest(`/school-records/school/${schoolId}`, { method: 'PUT', body: JSON.stringify(changes) })
      await onSaved()
    } catch (e) {
      setError(errorText(e, 'Could not save the school details'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-3 space-y-2 rounded border border-sky-200 bg-sky-50/50 p-3 text-sm">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {SCHOOL_FIELDS.map((f) => (
          <label key={f.key} className={`text-neutral-600 ${f.wide ? 'sm:col-span-2' : ''}`}>
            {f.label}
            {f.key === 'zone' ? (
              <select className={field} value={draft.zone} onChange={(e) => setDraft({ ...draft, zone: e.target.value })}>
                <option value="">—</option>
                {zoneOptions.map((z) => (
                  <option key={z} value={z}>{z}</option>
                ))}
              </select>
            ) : (
              <input
                className={field}
                value={draft[f.key]}
                inputMode={f.numeric || f.key === 'contact_mobile2' || f.key === 'pincode' ? 'numeric' : undefined}
                onChange={(e) => {
                  const value = f.numeric ? e.target.value.replace(/[^\d.]/g, '') : f.key === 'contact_mobile2' || f.key === 'pincode' ? e.target.value.replace(/\D/g, '') : e.target.value
                  setDraft({ ...draft, [f.key]: value })
                }}
              />
            )}
          </label>
        ))}
      </div>
      <p className="text-xs text-neutral-500">Saved on every deal record and lead of this school.</p>
      {error ? <p className="text-red-600">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="button" size="sm" disabled={busy || !Object.keys(changes).length || !draft.school_name.trim()} onClick={save}>
          {busy ? 'Saving…' : 'Save school info'}
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

type ProductDraft = { product_name: string; quantity: string; unit_price: string }

/** One deal record; Super Admin can edit its fin year, dates, products and amount, or delete it. */
function DealRecord({ order, canEdit, onChanged }: { order: any; canEdit: boolean; onChanged: (message: string, deletedDealId?: string) => Promise<void> }) {
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [year, setYear] = useState('')
  const [statusDate, setStatusDate] = useState('')
  const [deliveryDate, setDeliveryDate] = useState('')
  const [rows, setRows] = useState<ProductDraft[]>([])
  const [amount, setAmount] = useState('')

  const products = (order.products || []) as any[]
  const sub = [
    order.year ? `Fin year ${order.year}` : '',
    products.map((p) => (p.quantity ? `${p.product_name} × ${p.quantity}` : p.product_name)).filter(Boolean).join(', '),
    order.total_amount ? money(order.total_amount) : '',
    date(order.createdAt),
    order.actual_delivery_date ? `Delivered ${date(order.actual_delivery_date)}` : '',
  ].filter(Boolean).join(' · ')

  const startEdit = () => {
    setYear(order.year || '')
    setStatusDate(day(order.createdAt))
    setDeliveryDate(day(order.actual_delivery_date))
    setRows(products.map((p) => ({ product_name: p.product_name || '', quantity: String(p.quantity ?? 0), unit_price: String(p.unit_price ?? 0) })))
    setAmount(String(order.total_amount ?? 0))
    setError('')
    setEditing(true)
  }

  const changeRows = (next: ProductDraft[]) => {
    setRows(next)
    setAmount(String(next.reduce((sum, r) => sum + Number(r.quantity || 0) * Number(r.unit_price || 0), 0)))
  }
  const setRow = (index: number, patch: Partial<ProductDraft>) => changeRows(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)))

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await apiRequest(`/school-records/deals/${order._id}`, {
        method: 'PUT',
        body: JSON.stringify({
          year: year.trim(),
          status_date: statusDate,
          delivery_date: deliveryDate,
          products: rows.map((r) => ({ product_name: r.product_name.trim(), quantity: Number(r.quantity || 0), unit_price: Number(r.unit_price || 0) })),
          total_amount: Number(amount || 0),
        }),
      })
      setEditing(false)
      await onChanged('Deal record saved.')
    } catch (e) {
      setError(errorText(e, 'Could not save the deal record'))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    const ok = window.confirm(
      `Delete this deal record${order.year ? ` (${order.year})` : ''}?\n\nIts DCs and the payments recorded against them are deleted too. If it is the school's last deal record, the school is kept and becomes a Lead again.`
    )
    if (!ok) return
    setBusy(true)
    setError('')
    try {
      const res = await apiRequest<{ deleted: boolean; schoolNowLead: boolean; dcsDeleted: number }>(`/school-records/deals/${order._id}`, { method: 'DELETE' })
      const dcs = res.dcsDeleted ? ` ${res.dcsDeleted} DC(s) deleted with it.` : ''
      await onChanged(
        res.deleted
          ? `Deal record deleted.${dcs}${res.schoolNowLead ? ' The school has no DC left, so it is a Lead again.' : ''}`
          : `This was the school's last deal record, so it was kept and the school is a Lead again.${dcs}`,
        res.deleted ? order._id : undefined
      )
    } catch (e) {
      setError(errorText(e, 'Could not delete the deal record'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <Line
        main={`${order.dc_code || 'Deal'} · ${order.status || ''}`}
        sub={sub}
        actions={canEdit && !editing ? <RecordButtons busy={busy} onEdit={startEdit} onDelete={remove} /> : null}
      />
      {editing ? (
        <div className="mb-2 space-y-2 rounded border border-sky-200 bg-sky-50/50 p-2 text-sm">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <label className="text-neutral-600">
              Fin year
              <input className={field} value={year} onChange={(e) => setYear(e.target.value)} placeholder="2025-26" />
            </label>
            <label className="text-neutral-600">
              Status date
              <input type="date" className={field} value={statusDate} onChange={(e) => setStatusDate(e.target.value)} />
            </label>
            <label className="text-neutral-600">
              Delivery date
              <input type="date" className={field} value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
            </label>
          </div>
          <div className="space-y-1">
            <div className="grid grid-cols-[1fr_80px_100px_auto] gap-2 text-xs text-neutral-500">
              <span>Product</span>
              <span>Quantity</span>
              <span>Price (₹)</span>
              <span />
            </div>
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-[1fr_80px_100px_auto] items-center gap-2">
                <input className={cell} value={r.product_name} onChange={(e) => setRow(i, { product_name: e.target.value })} placeholder="Product" />
                <input className={cell} inputMode="numeric" value={r.quantity} onChange={(e) => setRow(i, { quantity: e.target.value.replace(/[^\d]/g, '') })} />
                <input className={cell} inputMode="decimal" value={r.unit_price} onChange={(e) => setRow(i, { unit_price: e.target.value.replace(/[^\d.]/g, '') })} />
                <button type="button" className="text-xs text-red-700" onClick={() => changeRows(rows.filter((_, j) => j !== i))}>
                  Remove
                </button>
              </div>
            ))}
            <button type="button" className="text-xs text-sky-700 underline" onClick={() => changeRows([...rows, { product_name: '', quantity: '0', unit_price: '0' }])}>
              + Add product
            </button>
          </div>
          <label className="block w-40 text-neutral-600">
            Amount (₹)
            <input className={field} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
          </label>
          {error ? <p className="text-red-600">{error}</p> : null}
          <div className="flex gap-2">
            <Button type="button" size="sm" disabled={busy || !year.trim() || !statusDate} onClick={save}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : error ? (
        <p className="text-sm text-red-600">{error}</p>
      ) : null}
    </div>
  )
}

/** One DC; Super Admin can edit its code, status and dates, or delete it. */
function DcRecord({ dc, canEdit, statuses, onChanged }: { dc: any; canEdit: boolean; statuses: string[]; onChanged: (message: string) => Promise<void> }) {
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [code, setCode] = useState('')
  const [status, setStatus] = useState('')
  const [dcDate, setDcDate] = useState('')
  const [deliveredDate, setDeliveredDate] = useState('')

  const sub = [
    dc.product ? `${dc.product}${dc.requestedQuantity ? ` × ${dc.requestedQuantity}` : ''}` : '',
    `DC date ${date(dc.dcDate || dc.createdAt)}`,
    dc.deliveredAt ? `Delivered ${date(dc.deliveredAt)}` : '',
  ].filter(Boolean).join(' · ')

  const startEdit = () => {
    setCode(dc.dc_code || '')
    setStatus(dc.status || '')
    setDcDate(day(dc.dcDate))
    setDeliveredDate(day(dc.deliveredAt))
    setError('')
    setEditing(true)
  }

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await apiRequest(`/school-records/dcs/${dc._id}`, {
        method: 'PUT',
        body: JSON.stringify({ dc_code: code.trim(), status, dc_date: dcDate, delivered_date: deliveredDate }),
      })
      setEditing(false)
      await onChanged('DC saved.')
    } catch (e) {
      setError(errorText(e, 'Could not save the DC'))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    const ok = window.confirm(
      `Delete DC ${dc.dc_code || ''}?\n\nPayments recorded against it are deleted too. If the school has no DC left, it becomes a Lead again.`
    )
    if (!ok) return
    setBusy(true)
    setError('')
    try {
      const res = await apiRequest<{ schoolNowLead: boolean }>(`/school-records/dcs/${dc._id}`, { method: 'DELETE' })
      await onChanged(`DC deleted.${res.schoolNowLead ? ' The school has no DC left, so it is a Lead again.' : ''}`)
    } catch (e) {
      setError(errorText(e, 'Could not delete the DC'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <Line
        main={`${dc.dc_code || 'DC'} · ${dc.status || ''}`}
        sub={sub}
        actions={canEdit && !editing ? <RecordButtons busy={busy} onEdit={startEdit} onDelete={remove} /> : null}
      />
      {editing ? (
        <div className="mb-2 space-y-2 rounded border border-sky-200 bg-sky-50/50 p-2 text-sm">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="text-neutral-600">
              DC code
              <input className={field} value={code} onChange={(e) => setCode(e.target.value)} />
            </label>
            <label className="text-neutral-600">
              Status
              <select className={field} value={status} onChange={(e) => setStatus(e.target.value)}>
                {(statuses.includes(status) ? statuses : [status, ...statuses]).map((s) => (
                  <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                ))}
              </select>
            </label>
            <label className="text-neutral-600">
              DC date
              <input type="date" className={field} value={dcDate} onChange={(e) => setDcDate(e.target.value)} />
            </label>
            <label className="text-neutral-600">
              Delivered date
              <input type="date" className={field} value={deliveredDate} onChange={(e) => setDeliveredDate(e.target.value)} />
            </label>
          </div>
          {error ? <p className="text-red-600">{error}</p> : null}
          <div className="flex gap-2">
            <Button type="button" size="sm" disabled={busy || !code.trim() || !status} onClick={save}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : error ? (
        <p className="text-sm text-red-600">{error}</p>
      ) : null}
    </div>
  )
}
