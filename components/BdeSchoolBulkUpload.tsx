'use client'

import { useEffect, useRef, useState } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { apiFetchUrl, apiRequest } from '@/lib/api'
import { toast } from 'sonner'

type Bde = { _id: string; name: string; empCode: string; cluster: string; phone: string }
type UploadError = { sheet: string; row: number; message: string }
type Doubt = {
  row: number
  school_code: string
  school_name: string
  action: 'create' | 'move' | 'unchanged'
  reasons: string[]
}
type Preview = {
  requiresConfirmation: true
  changed: boolean
  confirmationToken: string
  bde: Bde
  counts: { create: number; move: number; unchanged: number }
  doubts: Doubt[]
  errors: UploadError[]
  notices: string[]
}
type Summary = {
  bde: Bde
  created: number
  moved: number
  skipped: number
  errors: UploadError[]
  notices: string[]
}

const bdeLabel = (bde: Bde) =>
  [bde.name, bde.empCode || bde.phone, bde.cluster]
    .filter(Boolean)
    .join(' · ')

const actionLabel = {
  create: 'Create new school',
  move: 'Move existing school',
  unchanged: 'Keep existing school',
}

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem('authToken')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export default function BdeSchoolBulkUpload({ onUploaded }: { onUploaded: (bdeId: string) => void }) {
  const [open, setOpen] = useState(false)
  const [bdes, setBdes] = useState<Bde[]>([])
  const [loading, setLoading] = useState(false)
  const [bdeId, setBdeId] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [approved, setApproved] = useState<number[]>([])
  const [summary, setSummary] = useState<Summary | null>(null)
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const selected = bdes.find((bde) => bde._id === bdeId)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    apiRequest<{ bdes: Bde[] }>('/bulk-upload/bde')
      .then((data) => {
        if (!cancelled) setBdes(Array.isArray(data.bdes) ? data.bdes : [])
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load BDEs')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open])

  const clearFile = () => {
    setFile(null)
    if (inputRef.current) inputRef.current.value = ''
  }

  const changeBde = (value: string) => {
    setBdeId(value)
    clearFile()
    setPreview(null)
    setSummary(null)
    setError('')
  }

  const downloadFormat = async () => {
    try {
      const res = await fetch(apiFetchUrl('/bulk-upload/bde/format'), { headers: authHeaders() })
      if (!res.ok) throw new Error('Could not download the Excel format')
      const url = URL.createObjectURL(await res.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = 'BDE_SCHOOLS.xlsx'
      link.click()
      URL.revokeObjectURL(url)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not download the Excel format')
    }
  }

  const upload = async (confirmation?: Preview) => {
    if (!selected || !file || busy) return
    setBusy(true)
    setError('')
    try {
      const body = new FormData()
      body.append('file', file)
      body.append('bdeId', selected._id)
      if (confirmation) {
        body.append('confirmationToken', confirmation.confirmationToken)
        body.append('approvedRows', JSON.stringify(approved))
      }
      const res = await fetch(apiFetchUrl('/bulk-upload/bde'), {
        method: 'POST',
        headers: authHeaders(),
        body,
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.message || 'Bulk upload failed')
      if (data.requiresConfirmation) {
        const next = data as Preview
        setPreview(next)
        setApproved(next.doubts.map((doubt) => doubt.row))
        setSummary(null)
        return
      }
      const result = data.summary as Summary
      setPreview(null)
      setSummary(result)
      clearFile()
      toast.success(`School upload for ${result.bde.name} finished`)
      onUploaded(result.bde._id)
    } catch (err: unknown) {
      setPreview(null)
      setError(err instanceof Error ? err.message : 'Bulk upload failed')
      onUploaded(selected._id)
    } finally {
      setBusy(false)
    }
  }

  const allApproved = !!preview && approved.length === preview.doubts.length

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">BDE-wise school bulk upload</h2>
          <p className="text-sm text-neutral-600">Select a BDE to upload schools assigned to that BDE.</p>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => {
            if (open) changeBde('')
            setOpen(!open)
          }}
        >
          {open ? 'Close' : 'Bulk upload schools'}
        </Button>
      </div>

      {open ? (
        <div className="mt-4 space-y-3">
          <div className="max-w-md">
            <label htmlFor="bde-school-upload" className="mb-1 block text-sm font-medium">
              Select BDE
            </label>
            <select
              id="bde-school-upload"
              className="h-10 w-full rounded-md border bg-white px-3 text-sm"
              value={bdeId}
              disabled={busy || loading}
              onChange={(event) => changeBde(event.target.value)}
            >
              <option value="">{loading ? 'Loading BDEs…' : bdes.length ? 'Select BDE' : 'No active BDEs found'}</option>
              {bdes.map((bde) => (
                <option key={bde._id} value={bde._id}>
                  {bdeLabel(bde)}
                </option>
              ))}
            </select>
          </div>

          {selected ? (
            <div className="space-y-3 rounded-lg border bg-neutral-50 p-3">
              <p className="text-sm text-neutral-700">
                Every school in this Excel file will be assigned to <strong>{selected.name}</strong>.
                school_code and school_name are required. Use the optional school_products sheet to add products.
                Existing schools are identified by school code.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="outline" onClick={downloadFormat} disabled={busy}>
                  Download format
                </Button>
                <input
                  key={selected._id}
                  ref={inputRef}
                  type="file"
                  accept=".xlsx"
                  aria-label="School Excel file"
                  className="max-w-full text-sm"
                  disabled={busy}
                  onChange={(event) => {
                    setFile(event.target.files?.[0] || null)
                    setSummary(null)
                    setError('')
                  }}
                />
                <Button type="button" onClick={() => upload()} disabled={!file || busy}>
                  {busy ? 'Uploading…' : `Upload to ${selected.name}`}
                </Button>
              </div>
            </div>
          ) : null}

          {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}

          {summary ? (
            <div role="status" className="space-y-1 rounded-lg border p-3 text-sm">
              <p className="font-medium">
                {summary.bde.name}: {summary.created} created, {summary.moved} moved, {summary.skipped} skipped,{' '}
                {summary.errors.length} not saved
              </p>
              {summary.errors.map((item, index) => (
                <p key={`e-${index}`} className="text-red-700">
                  {item.sheet}, row {item.row}: {item.message}
                </p>
              ))}
              {summary.notices.map((notice, index) => (
                <p key={`n-${index}`} className="text-neutral-600">{notice}</p>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <Dialog
        open={!!preview}
        onOpenChange={(value) => {
          if (!value && !busy) setPreview(null)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Confirm school upload</DialogTitle>
            <DialogDescription>
              Nothing has been saved yet. Review these schools before uploading to {preview?.bde.name}.
            </DialogDescription>
          </DialogHeader>
          {preview ? (
            <div className="space-y-3 text-sm">
              {preview.changed ? (
                <p className="rounded-md bg-amber-50 p-3 text-amber-900">
                  The school data changed since the previous review. Check the updated details and confirm again.
                </p>
              ) : null}
              <p>
                New schools: {preview.counts.create} · Existing schools to move: {preview.counts.move} · Already
                assigned to this BDE: {preview.counts.unchanged}
              </p>
              {preview.doubts.length ? (
                <>
                  <label className="flex items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={allApproved}
                      disabled={busy}
                      onChange={(event) =>
                        setApproved(event.target.checked ? preview.doubts.map((doubt) => doubt.row) : [])
                      }
                    />
                    Select all rows below
                  </label>
                  <p className="text-neutral-600">Unticked rows will be skipped.</p>
                  <div className="max-h-[45vh] space-y-2 overflow-y-auto">
                    {preview.doubts.map((doubt) => (
                      <label key={doubt.row} className="flex cursor-pointer gap-3 rounded-md border p-3">
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={approved.includes(doubt.row)}
                          disabled={busy}
                          onChange={(event) =>
                            setApproved((current) =>
                              event.target.checked
                                ? [...current, doubt.row]
                                : current.filter((row) => row !== doubt.row)
                            )
                          }
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">
                            Row {doubt.row}: {doubt.school_name} ({doubt.school_code})
                          </span>
                          <span className="block text-xs text-sky-700">{actionLabel[doubt.action]}</span>
                          <span className="mt-1 block space-y-1 text-neutral-700">
                            {doubt.reasons.map((reason, index) => (
                              <span key={index} className="block">{reason}</span>
                            ))}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                </>
              ) : null}
              {preview.notices.length ? (
                <div className="rounded-md bg-amber-50 p-3 text-amber-900">
                  {preview.notices.map((notice, index) => <p key={index}>{notice}</p>)}
                </div>
              ) : null}
              {preview.errors.length ? (
                <div className="rounded-md bg-red-50 p-3 text-red-800">
                  <p className="font-medium">These rows will not be saved</p>
                  {preview.errors.map((item, index) => (
                    <p key={index}>{item.sheet}, row {item.row}: {item.message}</p>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setPreview(null)}>
              Cancel
            </Button>
            <Button type="button" disabled={busy || !preview} onClick={() => preview && upload(preview)}>
              {busy ? 'Saving…' : 'Confirm and upload'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
