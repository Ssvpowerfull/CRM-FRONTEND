'use client'

import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { apiRequest } from '@/lib/api'
import { usePermissions } from '@/components/permissions/PermissionsProvider'
import SchoolOverview from '@/components/SchoolOverviewPanel'
import BdeSchoolBulkUpload from '@/components/BdeSchoolBulkUpload'

/** Same tags as the server (backend utils/schoolStatus.js) and the app. */
const TAGS = ['Lead', 'PO Dropped', 'DC Dropped', 'Client for Renewal', 'Renewed'] as const
type Tag = (typeof TAGS)[number]

const TAG_CLASS: Record<Tag, string> = {
  Lead: 'bg-sky-100 text-sky-800',
  'PO Dropped': 'bg-amber-100 text-amber-800',
  'DC Dropped': 'bg-green-100 text-green-800',
  'Client for Renewal': 'bg-red-100 text-red-800',
  Renewed: 'bg-emerald-100 text-emerald-800',
}

type School = {
  _id: string
  school_name?: string
  school_code?: string
  old_school_code?: string
  contact_person?: string
  contact_mobile?: string
  zone?: string
  area?: string
  city?: string
  year?: string
  statusTag: Tag
  schoolLocation?: { latitude: number; longitude: number } | null
  assignedId?: string
  assignedName?: string
  assignedRole?: string
  /** Still on Super Admin — not given to a BDE / ZM / RM yet. */
  unassigned?: boolean
  zonalManagerId?: string
  zonalManagerName?: string
  assigned_to?: { _id?: string; name?: string; role?: string } | string | null
}

const isUnassigned = (s: School) =>
  s.unassigned === true || s.assignedRole === 'Super Admin'

type Person = {
  _id: string
  name?: string
  role?: string
  zone?: string
  zones?: string[]
  executiveManagerId?: { _id?: string; name?: string } | string | null
}

type ZoneRow = {
  name?: string
  managerId?: { _id?: string; name?: string; role?: string } | string | null
}

const assignedIdOf = (school: School) => {
  if (school.assignedId) return school.assignedId
  if (school.assigned_to && typeof school.assigned_to === 'object') return String(school.assigned_to._id || '')
  if (typeof school.assigned_to === 'string') return school.assigned_to
  return ''
}

const assignedLabel = (school: School) =>
  school.assignedName || (school.assigned_to && typeof school.assigned_to === 'object' ? school.assigned_to.name || '' : '')

const BDE_ROLES = new Set(['Executive', 'Sales BDE', 'Employee', 'BDE'])
/** Whose schools these are, seen from the login (same groups as the app). */
const GROUPS = ['mine', 'regional', 'zonal', 'bde', 'unassigned', 'none', 'other'] as const
type Group = (typeof GROUPS)[number]
const GROUP_LABEL: Record<Group, string> = {
  mine: 'My schools',
  regional: 'Regional Manager schools',
  zonal: 'Zonal Manager schools',
  bde: 'BDE schools',
  unassigned: 'Unassigned',
  none: 'No owner',
  other: 'Other staff',
}

function groupOf(school: School, myId: string): Group {
  if (isUnassigned(school)) return 'unassigned'
  const id = assignedIdOf(school)
  if (!id) return 'none'
  if (myId && id === myId) return 'mine'
  const role = school.assignedRole || (school.assigned_to && typeof school.assigned_to === 'object' ? school.assigned_to.role || '' : '')
  if (role === 'Regional Manager') return 'regional'
  if (role === 'Executive Manager') return 'zonal'
  if (BDE_ROLES.has(role)) return 'bde'
  return 'other'
}

const zoneKey = (name?: string) => String(name || '').trim().toLowerCase()

const managerIdOf = (value: Person['executiveManagerId'] | ZoneRow['managerId']) => {
  if (!value) return ''
  if (typeof value === 'object') return String(value._id || '')
  return String(value)
}

/** Fill Assigned to and Zonal Manager from the employee, zone, and manager records when the list omits them. */
async function withAssignments(rows: School[]): Promise<School[]> {
  const withIds = rows.map((school) => ({
    ...school,
    assignedId: assignedIdOf(school),
    assignedName: assignedLabel(school),
  }))
  if (withIds.every((school) => school.zonalManagerName)) return withIds

  const [employees, zones, managers] = await Promise.all([
    apiRequest<Person[]>('/employees').catch(() => [] as Person[]),
    apiRequest<ZoneRow[]>('/zones').catch(() => [] as ZoneRow[]),
    apiRequest<Person[]>('/executive-managers').catch(() => [] as Person[]),
  ])
  const people = new Map((Array.isArray(employees) ? employees : []).map((person) => [String(person._id), person]))
  const zonalManagers = Array.isArray(managers) ? managers : []
  const managerById = new Map(zonalManagers.map((manager) => [String(manager._id), manager]))
  for (const person of people.values()) {
    if (person.role === 'Executive Manager' && !managerById.has(String(person._id))) {
      managerById.set(String(person._id), person)
    }
  }
  const byZone = new Map<string, { id: string; name: string }>()
  for (const zone of Array.isArray(zones) ? zones : []) {
    const id = managerIdOf(zone.managerId)
    const manager = managerById.get(id)
    const name = manager?.name || (zone.managerId && typeof zone.managerId === 'object' ? zone.managerId.name || '' : '')
    if (zoneKey(zone.name) && id && name) byZone.set(zoneKey(zone.name), { id, name })
  }
  for (const manager of managerById.values()) {
    for (const name of [manager.zone, ...(manager.zones || [])]) {
      const key = zoneKey(name)
      if (key && !byZone.has(key)) byZone.set(key, { id: String(manager._id), name: manager.name || '' })
    }
  }
  const fromZones = (names: Array<string | undefined>) => {
    for (const name of names) {
      const hit = byZone.get(zoneKey(name))
      if (hit?.name) return hit
    }
    return null
  }

  return withIds.map((school) => {
    if (school.zonalManagerName) return school
    const person = school.assignedId ? people.get(school.assignedId) : undefined
    const assignedName = school.assignedName || person?.name || ''
    const assignedRole = school.assignedRole || person?.role || ''
    let zonalManagerId = school.zonalManagerId || ''
    let zonalManagerName = school.zonalManagerName || ''
    if (person?.role === 'Executive Manager' || assignedRole === 'Executive Manager') {
      zonalManagerId = String(person?._id || school.assignedId || '')
      zonalManagerName = person?.name || assignedName
    } else if (person?.executiveManagerId) {
      zonalManagerId = managerIdOf(person.executiveManagerId)
      zonalManagerName =
        (typeof person.executiveManagerId === 'object' ? person.executiveManagerId.name || '' : '') ||
        managerById.get(zonalManagerId)?.name ||
        people.get(zonalManagerId)?.name ||
        ''
    }
    if (!zonalManagerName) {
      const hit = fromZones([person?.zone, ...(person?.zones || []), school.zone])
      if (hit) {
        zonalManagerId = hit.id
        zonalManagerName = hit.name
      }
    }
    return {
      ...school,
      assignedName,
      assignedRole,
      unassigned: school.unassigned === true || assignedRole === 'Super Admin',
      zonalManagerId,
      zonalManagerName,
    }
  })
}

/** My Schools (same as the app): every school, leads and clients, with its status; click a school for all its details. */
export default function MySchoolsPage() {
  const { user } = usePermissions()
  const role = String(user?.role || '')
  const seesManagers = role === 'Admin' || role === 'Super Admin' || user?.isSuperAdmin === true
  const superAdmin = role === 'Super Admin' || user?.isSuperAdmin === true
  const seesTeam = seesManagers || role === 'Executive Manager' || role === 'Regional Manager'
  const picksManager = seesManagers || role === 'Regional Manager'
  const myId = String(user?._id || '')
  const [group, setGroup] = useState<'' | Group>('')
  const [filter, setFilter] = useState<'All' | Tag>('All')
  const [schools, setSchools] = useState<School[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [managerId, setManagerId] = useState('')
  const [assignedId, setAssignedId] = useState('')
  const [reload, setReload] = useState(0)
  const [recordNotice, setRecordNotice] = useState<{ schoolCode: string; message: string } | null>(null)
  const reopenCode = useRef('')

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    apiRequest<School[]>('/dc-orders/my-schools')
      .then(async (res) => {
        const rows = Array.isArray(res) ? res : []
        // A Zonal or Regional Manager's rows already carry their team's Zonal Manager from the server.
        const next = seesManagers ? await withAssignments(rows) : rows
        if (cancelled) return
        setSchools(next)
        const code = reopenCode.current
        reopenCode.current = ''
        if (code) {
          const same = next.find((row) => String(row.school_code || '').trim().toUpperCase() === code.trim().toUpperCase())
          setOpenId(same ? same._id : null)
        }
      })
      .catch(() => {
        if (!cancelled) setSchools([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [seesManagers, reload])

  const q = search.trim().toLowerCase()
  const groupCounts = useMemo(() => {
    const counts = new Map<Group, number>()
    for (const s of schools) {
      const g = groupOf(s, myId)
      counts.set(g, (counts.get(g) || 0) + 1)
    }
    return GROUPS.filter((g) => counts.has(g)).map((g) => [g, counts.get(g) || 0] as const)
  }, [schools, myId])
  const inGroup = useMemo(() => (group ? schools.filter((s) => groupOf(s, myId) === group) : schools), [schools, group, myId])
  const managers = useMemo(() => {
    const map = new Map<string, string>()
    for (const s of inGroup) {
      if (s.zonalManagerId) map.set(s.zonalManagerId, s.zonalManagerName || 'Zonal Manager')
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [inGroup])
  const assignees = useMemo(() => {
    const map = new Map<string, string>()
    for (const s of inGroup) {
      if (managerId && s.zonalManagerId !== managerId) continue
      if (s.assignedId) map.set(s.assignedId, assignedLabel(s) || 'Assigned')
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [inGroup, managerId])
  const scoped = useMemo(
    () =>
      inGroup.filter(
        (s) =>
          (!managerId || s.zonalManagerId === managerId) &&
          (!assignedId || s.assignedId === assignedId)
      ),
    [inGroup, managerId, assignedId]
  )
  const shown = useMemo(
    () =>
      scoped.filter(
        (s) =>
          (filter === 'All' || s.statusTag === filter) &&
          (!q || [s.school_name, s.school_code, s.old_school_code, s.area, s.city, s.contact_person, assignedLabel(s), s.zonalManagerName].some((v) => String(v || '').toLowerCase().includes(q)))
      ),
    [scoped, q, filter]
  )
  const count = (t: 'All' | Tag) => (t === 'All' ? scoped.length : scoped.filter((s) => s.statusTag === t).length)

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl md:text-3xl font-semibold text-neutral-900">My Schools</h1>
        <p className="text-sm text-neutral-600 mt-1">
          {seesManagers
            ? 'Schools assigned to Zonal Managers and BDEs. Click a school for its details.'
            : role === 'Regional Manager'
              ? 'Schools assigned to you, your Zonal Managers and their BDEs. Click a school for its details.'
              : seesTeam
                ? 'Schools assigned to you and to the BDEs you supervise. Click a school for its details.'
                : 'All your schools: leads and clients. Click a school for its details.'}
        </p>
      </div>
      {superAdmin ? <BdeSchoolBulkUpload onUploaded={() => setReload((value) => value + 1)} /> : null}
      {groupCounts.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2">
          {([['', schools.length], ...groupCounts] as Array<readonly ['' | Group, number]>).map(([g, n]) => (
            <button
              key={g || 'all'}
              onClick={() => {
                setGroup(g)
                setManagerId('')
                setAssignedId('')
              }}
              className={`rounded-full border px-3 py-1 text-sm ${group === g ? 'border-violet-600 bg-violet-600 text-white' : 'bg-white text-neutral-700'}`}
            >
              {g ? GROUP_LABEL[g] : 'All schools'} ({n})
            </button>
          ))}
        </div>
      ) : null}
      {seesTeam ? (
        <div className="flex flex-wrap items-center gap-2">
          {picksManager ? (
            <select
              className="h-9 rounded-md border bg-white px-3 text-sm"
              value={managerId}
              onChange={(e) => {
                setManagerId(e.target.value)
                setAssignedId('')
              }}
            >
              <option value="">All Zonal Managers</option>
              {managers.map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
          ) : null}
          <select
            className="h-9 rounded-md border bg-white px-3 text-sm"
            value={assignedId}
            onChange={(e) => setAssignedId(e.target.value)}
          >
            <option value="">{group === 'bde' ? 'All BDEs' : 'Everyone'}</option>
            {assignees.map(([id, name]) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {(['All', ...TAGS] as const).map((t) => (
          <button
            key={t}
            onClick={() => setFilter(t)}
            className={`rounded-full border px-3 py-1 text-sm ${filter === t ? 'border-sky-600 bg-sky-600 text-white' : 'bg-white text-neutral-700'}`}
          >
            {t} ({count(t)})
          </button>
        ))}
        <Input className="ml-auto w-full bg-white sm:w-72" placeholder="Search school / code / town" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-neutral-50 text-left text-neutral-600">
            <tr>
              <th className="py-2 px-3">School</th>
              <th className="py-2 px-3">Old school code</th>
              <th className="py-2 px-3">New school code</th>
              {seesTeam ? <th className="py-2 px-3">Zonal Manager</th> : null}
              {seesTeam ? <th className="py-2 px-3">Assigned to</th> : null}
              <th className="py-2 px-3">Contact</th>
              <th className="py-2 px-3">Area</th>
              <th className="py-2 px-3">Location</th>
              <th className="py-2 px-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={seesTeam ? 9 : 7} className="py-6 text-center text-neutral-500">Loading…</td>
              </tr>
            ) : shown.length === 0 ? (
              <tr>
                <td colSpan={seesTeam ? 9 : 7} className="py-6 text-center text-neutral-500">No schools found.</td>
              </tr>
            ) : (
              shown.map((s) => {
                const unassigned = isUnassigned(s)
                return (
                <Fragment key={s._id}>
                  <tr
                    className={`border-t cursor-pointer ${
                      unassigned
                        ? 'bg-purple-50 hover:bg-purple-100/80 border-l-4 border-l-purple-600'
                        : openId === s._id
                          ? 'bg-sky-50 hover:bg-neutral-50'
                          : 'hover:bg-neutral-50'
                    }`}
                    onClick={() => setOpenId(openId === s._id ? null : s._id)}
                  >
                    <td className={`py-2 px-3 font-medium ${unassigned ? 'text-purple-800' : ''}`}>
                      {s.school_name || '—'}
                      {unassigned ? (
                        <span className="ml-2 inline-block rounded-full bg-purple-100 px-2 py-0.5 text-xs font-semibold text-purple-800">
                          Unassigned
                        </span>
                      ) : null}
                    </td>
                    <td className={`py-2 px-3 ${unassigned ? 'text-purple-800' : ''}`}>{s.old_school_code || '—'}</td>
                    <td className={`py-2 px-3 ${unassigned ? 'text-purple-800' : ''}`}>{s.school_code || '—'}</td>
                    {seesTeam ? <td className="py-2 px-3">{s.zonalManagerName || '—'}</td> : null}
                    {seesTeam ? (
                      <td className={`py-2 px-3 ${unassigned ? 'text-purple-700 font-medium' : ''}`}>
                        {unassigned ? 'Super Admin (unassigned)' : assignedLabel(s) || '—'}
                      </td>
                    ) : null}
                    <td className="py-2 px-3">
                      {s.contact_person || '—'}
                      {s.contact_mobile ? <div className="text-xs text-neutral-500">{s.contact_mobile}</div> : null}
                    </td>
                    <td className="py-2 px-3">{[s.area, s.city].filter(Boolean).join(', ') || '—'}</td>
                    <td className="py-2 px-3">
                      {s.schoolLocation ? (
                        <a
                          className="text-sky-700 underline"
                          href={`https://www.google.com/maps/search/?api=1&query=${s.schoolLocation.latitude},${s.schoolLocation.longitude}`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                        >
                          View on map
                        </a>
                      ) : (
                        <span className="text-neutral-400">Not captured</span>
                      )}
                    </td>
                    <td className="py-2 px-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${TAG_CLASS[s.statusTag] || 'bg-neutral-100 text-neutral-700'}`}>{s.statusTag}</span>
                    </td>
                  </tr>
                  {openId === s._id ? (
                    <tr className={unassigned ? 'bg-purple-50/60' : 'bg-neutral-50'}>
                      <td colSpan={seesTeam ? 9 : 7} className="p-4">
                        <SchoolOverview
                          leadId={s._id}
                          onSchoolSaved={(saved) =>
                            setSchools((rows) => rows.map((row) => (row._id === s._id ? { ...row, ...saved } : row)))
                          }
                          notice={recordNotice && recordNotice.schoolCode === s.school_code ? recordNotice.message : ''}
                          onRecordsChanged={(change) => {
                            setRecordNotice(change)
                            reopenCode.current = change.schoolCode
                            setReload((value) => value + 1)
                          }}
                        />
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
                )
              })
            )}
          </tbody>
        </table>
      </Card>
    </div>
  )
}
