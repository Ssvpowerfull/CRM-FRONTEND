'use client'

import { FormEvent, useEffect, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  isScreenUnlocked,
  passwordMatches,
  screenLockForPath,
  screenLockTitle,
  unlockScreen,
  type ScreenLockKey,
} from '@/lib/screenPassword'

export function ScreenPasswordGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || ''
  const searchParams = useSearchParams()
  const search = searchParams?.toString() || ''
  const lockKey = screenLockForPath(pathname, search)
  const [ready, setReady] = useState(false)
  const [unlocked, setUnlocked] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setPassword('')
    setError('')
    if (!lockKey) {
      setUnlocked(true)
      setReady(true)
      return
    }
    setUnlocked(isScreenUnlocked(lockKey))
    setReady(true)
  }, [lockKey])

  if (!lockKey) return <>{children}</>
  if (!ready) {
    return <div className="py-16 text-center text-sm text-neutral-500">Checking access…</div>
  }
  if (unlocked) return <>{children}</>

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!passwordMatches(password)) {
      setError('Wrong password. This screen stays locked.')
      setPassword('')
      return
    }
    unlockScreen(lockKey as ScreenLockKey)
    setUnlocked(true)
  }

  return (
    <Card className="mx-auto mt-10 max-w-md p-6">
      <div className="mb-4 flex items-center gap-2 text-neutral-900">
        <Lock className="h-5 w-5" />
        <h1 className="text-lg font-semibold">{screenLockTitle(lockKey)}</h1>
      </div>
      <p className="mb-4 text-sm text-neutral-600">Enter the password to open this screen.</p>
      <form className="space-y-4" onSubmit={submit}>
        <div className="space-y-2">
          <Label htmlFor="screen-password">Password</Label>
          <Input
            id="screen-password"
            type="password"
            autoComplete="off"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoFocus
          />
        </div>
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        <Button type="submit" className="w-full">
          Unlock
        </Button>
      </form>
    </Card>
  )
}
