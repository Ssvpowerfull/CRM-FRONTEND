'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { apiRequest } from '@/lib/api'
import { getCurrentUser } from '@/lib/auth'
import { toast } from 'sonner'

type DeleteType = { key: string; label: string; note: string; count: number }
type DeleteRecord = { id: string; title: string; detail: string }

export default function DeleteDataPage() {
  const router = useRouter()
  const [types, setTypes] = useState<DeleteType[]>([])
  const [type, setType] = useState('')
  const [records, setRecords] = useState<DeleteRecord[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [confirmText, setConfirmText] = useState('')
  const [loading, setLoading] = useState(true)
  const [deleting, setDeleting] = useState(false)

  const current = useMemo(() => types.find((item) => item.key === type) || null, [types, type])

  const loadTypes = async () => {
    const data = await apiRequest<{ types: DeleteType[] }>('/super-admin-delete/types')
    setTypes(data.types || [])
    if (!type && data.types?.[0]) setType(data.types[0].key)
  }

  const loadRecords = async (nextType = type, nextQuery = query) => {
    if (!nextType) return
    const data = await apiRequest<{ records: DeleteRecord[] }>(
      `/super-admin-delete/${nextType}?q=${encodeURIComponent(nextQuery)}`
    )
    setRecords(data.records || [])
    setSelected([])
  }

  useEffect(() => {
    const user = getCurrentUser()
    if (!user || (user.role !== 'Super Admin' && !user.isSuperAdmin)) {
      toast.error('Only Super Admin can delete company data')
      router.replace('/dashboard')
      return
    }
    setLoading(true)
    loadTypes()
      .catch((error: unknown) => toast.error(error instanceof Error ? error.message : 'Failed to load delete types'))
      .finally(() => setLoading(false))
  }, [router])

  useEffect(() => {
    if (!type) return
    loadRecords(type, query).catch((error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Failed to load records')
    })
  }, [type])

  const toggle = (id: string) => {
    setSelected((currentIds) => (currentIds.includes(id) ? currentIds.filter((item) => item !== id) : [...currentIds, id]))
  }

  const allSelected = records.length > 0 && records.every((record) => selected.includes(record.id))

  const toggleAll = () => {
    setSelected(allSelected ? [] : records.map((record) => record.id))
  }

  const handleDelete = async () => {
    if (!type || selected.length === 0) {
      toast.error('Select at least one record')
      return
    }
    if (confirmText !== 'DELETE') {
      toast.error('Type DELETE to confirm')
      return
    }
    setDeleting(true)
    const result = { deleted: 0, errors: [] as { id: string; message: string }[] }
    try {
      const ids = [...selected]
      for (let start = 0; start < ids.length; start += 50) {
        const batch = await apiRequest<{ deleted: number; errors: { id: string; message: string }[] }>('/super-admin-delete', {
          method: 'POST',
          body: JSON.stringify({ type, ids: ids.slice(start, start + 50), confirm: 'DELETE' }),
        })
        result.deleted += batch.deleted || 0
        result.errors.push(...(batch.errors || []))
      }
      if (result.deleted) toast.success(`Deleted ${result.deleted}`)
      if (result.errors.length) toast.error(result.errors[0].message)
      setConfirmText('')
      await loadTypes()
      await loadRecords(type, query)
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Delete failed'
      toast.error(result.deleted ? `Deleted ${result.deleted}. ${message}` : message)
      if (result.deleted) {
        setConfirmText('')
        await loadTypes().catch(() => undefined)
        await loadRecords(type, query).catch(() => undefined)
      }
    } finally {
      setDeleting(false)
    }
  }

  if (loading) {
    return <div className="text-sm text-neutral-500">Loading…</div>
  }

  return (
    <div className="space-y-4">
      <Card className="p-4 md:p-6">
        <h1 className="text-2xl font-semibold">Delete data</h1>
        <p className="text-sm text-neutral-600 mt-2 max-w-3xl">
          Super Admin only. Use this rarely, when a live record has to be removed. Schools are deleted by school code.
          Your Super Admin login stays. Type DELETE to confirm.
        </p>
      </Card>

      <Card className="p-4 md:p-6 space-y-4">
        <div className="flex flex-wrap gap-2">
          {types.map((item) => (
            <Button
              key={item.key}
              type="button"
              variant={item.key === type ? 'default' : 'outline'}
              onClick={() => setType(item.key)}
            >
              {item.label} ({item.count})
            </Button>
          ))}
        </div>
        {current ? <p className="text-sm text-neutral-600">{current.note}</p> : null}
        <div className="flex flex-wrap gap-2">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search"
            className="max-w-sm bg-white"
          />
          <Button type="button" variant="outline" onClick={() => loadRecords(type, query)}>
            Search
          </Button>
        </div>
        {records.length > 0 ? (
          <label className="flex items-center gap-3 p-3 text-sm cursor-pointer border rounded-md bg-neutral-50">
            <input
              type="checkbox"
              checked={allSelected}
              ref={(element) => {
                if (element) element.indeterminate = selected.length > 0 && !allSelected
              }}
              onChange={toggleAll}
              disabled={deleting}
              aria-label="Select all"
            />
            <span className="font-medium">Select all ({records.length})</span>
          </label>
        ) : null}
        <div className="border rounded-md divide-y max-h-[420px] overflow-y-auto bg-white">
          {records.length === 0 ? (
            <p className="p-4 text-sm text-neutral-500">No records found.</p>
          ) : (
            records.map((record) => (
              <label key={record.id} className="flex items-start gap-3 p-3 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={selected.includes(record.id)}
                  onChange={() => toggle(record.id)}
                  className="mt-1"
                />
                <span>
                  <span className="font-medium">{record.title}</span>
                  {record.detail ? <span className="block text-neutral-500">{record.detail}</span> : null}
                </span>
              </label>
            ))
          )}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <p className="text-sm mb-1">Type DELETE to confirm</p>
            <Input value={confirmText} onChange={(event) => setConfirmText(event.target.value)} className="w-40 bg-white" />
          </div>
          <Button type="button" variant="destructive" disabled={deleting || selected.length === 0} onClick={handleDelete}>
            {deleting ? 'Deleting…' : `Delete selected (${selected.length})`}
          </Button>
        </div>
      </Card>
    </div>
  )
}
