export interface SavedBillItem {
  provider: string
  customerCode: string
  customerName?: string
  paidAt: string
}

const MAX_RECENT_PHONES = 5
const MAX_SAVED_BILLS = 6

function phoneStorageKey(ownerId: string): string {
  return `finvault:utilities:recent-phones:${ownerId || 'guest'}`
}

function billStorageKey(ownerId: string): string {
  return `finvault:utilities:saved-bills:${ownerId || 'guest'}`
}

function readJson<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage quota or private mode restrictions.
  }
}

export function loadRecentTopupPhones(ownerId: string): string[] {
  const items = readJson<unknown>(phoneStorageKey(ownerId), [])
  if (!Array.isArray(items)) return []
  return items.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).slice(0, MAX_RECENT_PHONES)
}

export function saveRecentTopupPhone(ownerId: string, phone: string): string[] {
  const trimmed = phone.trim()
  if (!trimmed) return loadRecentTopupPhones(ownerId)
  const next = [trimmed, ...loadRecentTopupPhones(ownerId).filter((p) => p !== trimmed)].slice(
    0,
    MAX_RECENT_PHONES
  )
  writeJson(phoneStorageKey(ownerId), next)
  return next
}

export function loadSavedBills(ownerId: string): SavedBillItem[] {
  const items = readJson<unknown>(billStorageKey(ownerId), [])
  if (!Array.isArray(items)) return []
  return items
    .filter(
      (v): v is SavedBillItem =>
        Boolean(v) &&
        typeof v === 'object' &&
        typeof (v as SavedBillItem).provider === 'string' &&
        typeof (v as SavedBillItem).customerCode === 'string'
    )
    .slice(0, MAX_SAVED_BILLS)
}

export function savePaidBill(
  ownerId: string,
  entry: Omit<SavedBillItem, 'paidAt'>
): SavedBillItem[] {
  const provider = entry.provider.trim().toUpperCase()
  const customerCode = entry.customerCode.trim().toUpperCase()
  if (!provider || !customerCode) return loadSavedBills(ownerId)
  const existing = loadSavedBills(ownerId).filter(
    (item) => !(item.provider === provider && item.customerCode === customerCode)
  )
  const next: SavedBillItem[] = [
    {
      provider,
      customerCode,
      ...(entry.customerName ? { customerName: entry.customerName } : {}),
      paidAt: new Date().toISOString(),
    },
    ...existing,
  ].slice(0, MAX_SAVED_BILLS)
  writeJson(billStorageKey(ownerId), next)
  return next
}

export interface TelcoCarrierInfo {
  name: string
  badgeClass: string
}

export function detectTelcoCarrier(phone: string): TelcoCarrierInfo | null {
  const normalized = phone.replace(/[^\d+]/g, '')
  const local = normalized.startsWith('+84')
    ? `0${normalized.slice(3)}`
    : normalized.startsWith('84') && normalized.length >= 11
      ? `0${normalized.slice(2)}`
      : normalized
  if (local.length < 3 || !local.startsWith('0')) return null
  const prefix = local.slice(0, 3)

  if (['086', '096', '097', '098', '032', '033', '034', '035', '036', '037', '038', '039'].includes(prefix)) {
    return { name: 'Viettel', badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30' }
  }
  if (['089', '090', '093', '070', '076', '077', '078', '079'].includes(prefix)) {
    return { name: 'MobiFone', badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' }
  }
  if (['088', '091', '094', '081', '082', '083', '084', '085'].includes(prefix)) {
    return { name: 'VinaPhone', badgeClass: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30' }
  }
  if (['092', '056', '058'].includes(prefix)) {
    return { name: 'Vietnamobile', badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' }
  }
  if (['099', '059'].includes(prefix)) {
    return { name: 'Gmobile', badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' }
  }
  return null
}

