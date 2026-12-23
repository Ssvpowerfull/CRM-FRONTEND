'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { markBrandIntroPlayed } from '@/lib/brand-intro'
import { clearScreenUnlocks } from '@/lib/screenPassword'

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
      clearScreenUnlocks()
      router.push('/auth/login')
    }, 2000)
  }

  return { leaving, signOut }
}
