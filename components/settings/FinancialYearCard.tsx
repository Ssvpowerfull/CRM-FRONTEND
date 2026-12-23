'use client'

import { useEffect, useState } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { apiRequest } from '@/lib/api'
import { toast } from 'sonner'

const STATUS_KEYS = [
  'Lead',
  'PO Dropped',
  'DC Dropped',
  'Ever Clients',
  'Client for Renewal',
  'Renewed',
] as const

type StatusKey = (typeof STATUS_KEYS)[number]
type Range = { from: string; to: string }
type Setting = {
  applied?: boolean
  currentYear: string
  ranges: Record<StatusKey, Range>
}

function emptyRanges(): Record<StatusKey, Range> {
  return Object.fromEntries(STATUS_KEYS.map((status) => [status, { from: '', to: '' }])) as Record<StatusKey, Range>
}

export function FinancialYearCard({ canSave }: { canSave: boolean }) {
  const [setting, setSetting] = useState<Setting>({ applied: false, currentYear: '', ranges: emptyRanges() })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const data = await apiRequest<Setting>('/financial-year')
        if (cancelled) return
        setSetting({
          applied: !!data?.applied,
          currentYear: data?.currentYear || '',
          ranges: { ...emptyRanges(), ...(data?.ranges || {}) },
        })
      } catch (e: unknown) {
        if (!cancelled) toast.error(e instanceof Error ? e.message : 'Failed to load financial year')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const setRange = (status: StatusKey, field: 'from' | 'to', value: string) => {
    setSetting((prev) => ({
      ...prev,
      ranges: { ...prev.ranges, [status]: { ...prev.ranges[status], [field]: value } },
    }))
  }

  const save = async () => {
    setSaving(true)
    try {
      const saved = await apiRequest<Setting>('/financial-year', {
        method: 'PUT',
        body: JSON.stringify({ currentYear: setting.currentYear.trim(), ranges: setting.ranges }),
      })
      setSetting({
        applied: true,
        currentYear: saved.currentYear,
        ranges: { ...emptyRanges(), ...(saved.ranges || {}) },
      })
      toast.success('Financial year saved. School lists now use these dates.')
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Failed to save financial year')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
        <div>
          <h2 className="text-xl font-semibold">Financial Year</h2>
          <p className="text-sm text-neutral-500 mt-1 max-w-2xl">
            School status date decides the year. A status dated inside its from–to window belongs to this financial year.
            Until Super Admin saves, lists keep April–March.
          </p>
          {!canSave && (
            <p className="text-sm text-neutral-500 mt-1">Admin can view this setting. Only Super Admin can save it.</p>
          )}
          {!loading && !setting.applied && (
            <p className="text-sm text-amber-700 mt-1">Not saved yet. Prefill uses the current academic year and this India month.</p>
          )}
        </div>
        {canSave && (
          <Button onClick={save} disabled={saving || loading}>
            {saving ? 'Saving…' : 'Save financial year'}
          </Button>
        )}
      </div>
      {loading ? (
        <p className="text-sm text-neutral-500">Loading financial year…</p>
      ) : (
        <div className="space-y-4">
          <div className="max-w-xs">
            <Label htmlFor="financial-year-label">Financial year</Label>
            <Input
              id="financial-year-label"
              className="mt-1"
              value={setting.currentYear}
              disabled={!canSave}
              placeholder="2026-27"
              onChange={(e) => setSetting((prev) => ({ ...prev, currentYear: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {STATUS_KEYS.map((status) => (
              <div key={status} className="border border-neutral-200 rounded-lg p-3">
                <p className="font-medium text-neutral-900 mb-2">{status}</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor={`fy-${status}-from`}>From date</Label>
                    <Input
                      id={`fy-${status}-from`}
                      className="mt-1"
                      type="date"
                      allowPastDates
                      disabled={!canSave}
                      value={setting.ranges[status]?.from || ''}
                      onChange={(e) => setRange(status, 'from', e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor={`fy-${status}-to`}>To date</Label>
                    <Input
                      id={`fy-${status}-to`}
                      className="mt-1"
                      type="date"
                      allowPastDates
                      disabled={!canSave}
                      value={setting.ranges[status]?.to || ''}
                      onChange={(e) => setRange(status, 'to', e.target.value)}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  )
}
