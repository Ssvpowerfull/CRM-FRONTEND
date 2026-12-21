'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/** File-only “App Dashboard Data Upload” removed — redirect away from old bookmarks. */
export default function DashboardDataUploadRemovedPage() {
  const router = useRouter()
  useEffect(() => {
    router.replace('/dashboard/settings/password')
  }, [router])
  return <p className="text-sm text-neutral-500">This page was removed.</p>
}
