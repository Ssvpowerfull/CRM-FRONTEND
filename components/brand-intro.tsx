'use client'

/** Two-second shield appear. No extra background colour. */
export function BrandIntro() {
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-background" role="img" aria-label="Viswam">
      <img src="/viswam-shield.png" alt="" className="viswam-shield-intro h-[260px] w-[220px] object-contain" />
    </div>
  )
}
