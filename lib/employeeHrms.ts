/**
 * Employee form wording and rules shared by the web form (components/employees/EmployeeForm.tsx).
 * The app keeps an identical copy in mobile-view/src/utils/employeeHrms.ts; the backend rules
 * live in backend/utils/employeeFields.js.
 */

/** Onboarding checklist, in this order. */
export const ONBOARDING_ITEMS = [
  'Offer Letter',
  'Product Training',
  'Management Interaction',
  'Account Session',
  'Trainer Kit',
  'Marketing Kit (BDE)',
  'App Training',
  'SIM',
  'ID Cards',
  'Visiting Cards',
  'Laptop',
  'Others',
] as const

const LEGACY_ONBOARDING_ITEMS: Record<string, string> = {
  'Visiting cards': 'Visiting Cards',
  'Id cards': 'ID Cards',
  Sim: 'SIM',
  'Training Manuals': 'Trainer Kit',
}

/** Saved checklist → current item names, in checklist order. */
export function onboardingFromSaved(saved: unknown): string[] {
  const picked = (Array.isArray(saved) ? saved : []).map((item) => {
    const name = String(item || '').trim()
    return LEGACY_ONBOARDING_ITEMS[name] || name
  })
  return ONBOARDING_ITEMS.filter((item) => picked.includes(item))
}

/** Products not yet ticked under Product Training. */
export function productsLeftForTraining(productNames: string[], ticked: string[]): string[] {
  const done = new Set(ticked.map((name) => name.toLowerCase()))
  return productNames.filter((name) => !done.has(name.toLowerCase()))
}

/** Onboarding is optional. A ticked product is checked when the list is saved. */
export function onboardingError(_checklist: string[], _ticked: string[], _otherNote: string, _productNames: string[]): string | null {
  return null
}

export type PermanentAddressDetails = {
  doorNo: string
  street: string
  villageTownCity: string
  landmark: string
  pincode: string
  mandal: string
  district: string
  state: string
}

/** Permanent address parts with their labels. Every part is optional. */
export const PERMANENT_ADDRESS_FIELDS: { key: keyof PermanentAddressDetails; label: string; required: boolean }[] = [
  { key: 'doorNo', label: 'Door / House No.', required: false },
  { key: 'street', label: 'Street Name / Locality', required: false },
  { key: 'villageTownCity', label: 'Village / Town / City', required: false },
  { key: 'landmark', label: 'Landmark', required: false },
  { key: 'pincode', label: 'PIN Code', required: false },
  { key: 'mandal', label: 'Mandal / Sub-District', required: false },
  { key: 'district', label: 'District', required: false },
  { key: 'state', label: 'State', required: false },
]

export function emptyPermanentAddress(): PermanentAddressDetails {
  return { doorNo: '', street: '', villageTownCity: '', landmark: '', pincode: '', mandal: '', district: '', state: '' }
}

export function permanentAddressFromSaved(saved: any): PermanentAddressDetails {
  const out = emptyPermanentAddress()
  for (const { key } of PERMANENT_ADDRESS_FIELDS) out[key] = String(saved?.[key] || '')
  return out
}

export function isBlankPermanentAddress(details: PermanentAddressDetails): boolean {
  return PERMANENT_ADDRESS_FIELDS.every(({ key }) => !details[key].trim())
}

/** One-line address, the same text the backend stores in permanentAddress. */
export function formatPermanentAddress(details: PermanentAddressDetails): string {
  const parts = (['doorNo', 'street', 'landmark', 'villageTownCity', 'mandal', 'district', 'state'] as const)
    .map((key) => details[key].trim())
    .filter(Boolean)
  const pin = details.pincode.trim()
  return `${parts.join(', ')}${pin ? ` - ${pin}` : ''}`
}

/** Problem with an address (permanent or temporary; both have the same parts), or null. */
export function permanentAddressError(details: PermanentAddressDetails, title = 'Permanent address'): string | null {
  const pin = details.pincode.trim()
  if (pin && !/^\d{6}$/.test(pin)) return `${title}: PIN Code must contain 6 digits`
  return null
}

/** Designation shown for a connected employee: their designation, else their user type. */
const ROLE_LABELS: Record<string, string> = {
  'Executive Manager': 'Zonal Manager',
  Manager: 'Product Manager',
  Executive: 'BDE',
  'Sales BDE': 'BDE',
  Employee: 'BDE',
}
export function employeeDesignation(employee: { role?: string; designation?: string } | null | undefined): string {
  if (!employee) return ''
  const designation = String(employee.designation || '').trim()
  if (designation) return designation
  const role = String(employee.role || '')
  return ROLE_LABELS[role] || role
}
