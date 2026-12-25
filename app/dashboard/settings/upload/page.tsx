'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { apiFetchUrl, apiRequest } from '@/lib/api'
import { getCurrentUser } from '@/lib/auth'
import { toast } from 'sonner'

type SheetFormat = { name: string; columns: string[] }
type SeparateOption = { key: string; title: string; filename: string; note: string; sheets: SheetFormat[] }
type FormatResponse = { financialYearSaved: boolean; sheets: SheetFormat[]; separate: SeparateOption[] }
type SheetResult = { created: number; skipped: number; errors: { sheet: string; row: number; message: string }[] }

export default function BulkUploadPage() {
  const router = useRouter()
  const [format, setFormat] = useState<FormatResponse | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [separateFiles, setSeparateFiles] = useState<Record<string, File | null>>({})
  const [uploading, setUploading] = useState('')
  const [summary, setSummary] = useState<Record<string, SheetResult> | null>(null)

  useEffect(() => {
    const user = getCurrentUser()
    if (!user || (user.role !== 'Super Admin' && !user.isSuperAdmin)) {
      toast.error('Only Super Admin can bulk upload company data')
      router.replace('/dashboard')
      return
    }
    apiRequest<FormatResponse>('/bulk-upload/format')
      .then(setFormat)
      .catch((error: unknown) => toast.error(error instanceof Error ? error.message : 'Failed to load format'))
  }, [router])

  const downloadFormat = async (option?: SeparateOption) => {
    const token = localStorage.getItem('authToken')
    const query = option ? `/bulk-upload/format?download=1&option=${option.key}` : '/bulk-upload/format?download=1'
    const res = await fetch(apiFetchUrl(query), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
    if (!res.ok) {
      toast.error('Could not download the fixed format')
      return
    }
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = option?.filename || 'COMPANY_BULK_UPLOAD.xlsx'
    link.click()
    URL.revokeObjectURL(url)
  }

  const uploadWorkbook = async (chosen: File | null, optionKey?: string) => {
    if (!chosen) {
      toast.error('Choose the fixed Excel workbook')
      return
    }
    setUploading(optionKey || 'company')
    try {
      const token = localStorage.getItem('authToken')
      const body = new FormData()
      body.append('file', chosen)
      if (optionKey) body.append('option', optionKey)
      const res = await fetch(apiFetchUrl('/bulk-upload'), {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body,
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.message || 'Bulk upload failed')
      setSummary(data.summary || {})
      toast.success('Bulk upload finished. Blank cells stayed blank.')
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Bulk upload failed')
    } finally {
      setUploading('')
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-4 md:p-6">
        <h1 className="text-2xl font-semibold">Bulk upload</h1>
        <p className="text-sm text-neutral-600 mt-2 max-w-3xl">
          Upload the company workbook, or upload one company sheet at a time.
          A blank required cell is not saved. Role names must match. A filled phone number must be unique.
          Other cells stay as entered. Role permission ticks stay on Roles & Permissions.
        </p>
        <div className="flex flex-wrap gap-3 mt-4">
          <Button type="button" variant="outline" onClick={() => downloadFormat()}>
            Download company format
          </Button>
          <input
            type="file"
            accept=".xlsx"
            onChange={(event) => setFile(event.target.files?.[0] || null)}
          />
          <Button
            type="button"
            onClick={() => uploadWorkbook(file)}
            disabled={!!uploading}
          >
            {uploading === 'company' ? 'Uploading…' : 'Upload company workbook'}
          </Button>
        </div>
      </Card>

      <Card className="p-4 md:p-6">
        <h2 className="text-lg font-semibold mb-3">Company workbook</h2>
        <p className="text-sm text-neutral-600 mb-4">
          Each of these 10 sheets can also be uploaded alone below.
          Required cells cannot be blank. Role names can be the stored name or the display name, such as Zonal Manager or BDE.
          A filled phone number must be unique. Several emails or values use | between them.
        </p>
        <div className="space-y-3">
          {(format?.sheets || []).map((sheet, index) => (
            <div key={sheet.name} className="border rounded-lg p-3">
              <p className="font-medium">
                {index + 1}. {sheet.name}
              </p>
              <p className="text-sm text-neutral-600 mt-1">{sheet.columns.join(', ')}</p>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-4 md:p-6">
        <h2 className="text-lg font-semibold mb-3">Individual uploads</h2>
        <p className="text-sm text-neutral-600 mb-4">
          Upload one sheet at a time. A blank required cell is not saved. A filled phone number must be unique.
        </p>
        <div className="space-y-4">
          {(format?.separate || []).map((option, index) => (
            <div key={option.key} className="border rounded-lg p-4">
              <p className="font-medium">
                {index + 1}. {option.title}
              </p>
              <p className="text-sm text-neutral-600 mt-1">{option.note}</p>
              {option.sheets.map((sheet) => (
                <p key={sheet.name} className="text-sm text-neutral-600 mt-1">
                  {sheet.name}: {sheet.columns.join(', ')}
                </p>
              ))}
              <div className="flex flex-wrap gap-3 mt-3">
                <Button type="button" variant="outline" onClick={() => downloadFormat(option)}>
                  Download {option.filename}
                </Button>
                <input
                  type="file"
                  accept=".xlsx"
                  onChange={(event) =>
                    setSeparateFiles((current) => ({ ...current, [option.key]: event.target.files?.[0] || null }))
                  }
                />
                <Button
                  type="button"
                  onClick={() => uploadWorkbook(separateFiles[option.key] || null, option.key)}
                  disabled={!!uploading}
                >
                  {uploading === option.key ? 'Uploading…' : 'Upload'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {summary && (
        <Card className="p-4 md:p-6">
          <h2 className="text-lg font-semibold mb-3">Upload result</h2>
          {Object.entries(summary).map(([sheet, result]) => (
            <div key={sheet} className="mb-3">
              <p className="font-medium">
                {sheet}: created {result.created}, already live {result.skipped}, stopped {result.errors.length}
              </p>
              {result.errors.slice(0, 20).map((error) => (
                <p key={`${sheet}-${error.row}-${error.message}`} className="text-sm text-red-700">
                  Row {error.row}: {error.message}
                </p>
              ))}
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}
