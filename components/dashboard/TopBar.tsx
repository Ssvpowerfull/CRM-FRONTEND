'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { BrandIntro } from '@/components/brand-intro'
import { useBrandSignOut } from '@/lib/use-brand-sign-out'

export function TopBar() {
  const { leaving, signOut } = useBrandSignOut()
  const [company] = useState('Viswam EduTech')
  const [visible, setVisible] = useState(true)
  const lastY = useRef(0)

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY
      if (y > lastY.current + 10) {
        setVisible(false)
      } else if (y < lastY.current - 10) {
        setVisible(true)
      }
      lastY.current = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header
      className={`sticky top-0 z-30 shrink-0 border-b border-neutral-200/50 bg-white/80 backdrop-blur-xl shadow-sm transition-all duration-300 ease-out ${
        visible ? 'translate-y-0 opacity-100' : '-translate-y-full opacity-0'
      }`}
    >
      <div className="flex h-16 items-center justify-between px-4 md:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <Image
            src="/viswam-logo.png"
            alt="Viswam EduTech"
            width={36}
            height={36}
            className="h-9 w-9 object-contain"
          />
          <span className="text-base font-semibold tracking-tight text-neutral-900">{company}</span>
        </div>
        {leaving ? <BrandIntro /> : null}
        <button
          onClick={signOut}
          className="text-sm font-medium text-neutral-700 hover:text-neutral-900 px-4 py-2 rounded-lg hover:bg-neutral-100/80 transition-all duration-200"
        >
          Sign out
        </button>
      </div>
    </header>
  )
}
