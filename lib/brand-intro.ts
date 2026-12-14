'use client'

const SKIP_MS = 4000

let playedUntil = 0

/** The next screen should not play the logo again. */
export function markBrandIntroPlayed() {
  playedUntil = Date.now() + SKIP_MS
}

export function brandIntroJustPlayed() {
  return Date.now() < playedUntil
}
