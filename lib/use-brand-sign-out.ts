'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { markBrandIntroPlayed } from '@/lib/brand-intro'

export function useBrandSignOut() {
  const router = useRouter()
  const [leaving, setLeaving] = useState(false)

  const signOut = () => {
    if (leaving) return
    setLeaving(true)
    markBrandIntroPlayed()
    window.setTimeout(() => {
      localStorage.removeItem('authToken')
      localStorage.removeItem('authUser')
      router.push('/auth/login')
    }, 2000)
  }

  return { leaving, signOut }
}
