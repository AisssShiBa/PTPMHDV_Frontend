import * as SecureStore from 'expo-secure-store'

export interface MobileSavedBill {
  provider: string
  customerCode: string
}

const MAX_ITEMS = 5

function safeKey(prefix: string, ownerId?: string): string {
  const cleanOwner = (ownerId || 'guest').replace(/[^A-Za-z0-9._-]/g, '_')
  return `${prefix}.${cleanOwner}`
}

async function readList<T>(key: string): Promise<T[]> {
  try {
    const raw = await SecureStore.getItemAsync(key)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

async function writeList(key: string, value: unknown): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, JSON.stringify(value))
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

export function loadMobileRecentPhones(ownerId?: string): Promise<string[]> {
  return readList<string>(safeKey('finvault.util.phones', ownerId))
}

export async function saveMobileRecentPhone(ownerId: string | undefined, phone: string): Promise<string[]> {
  const trimmed = phone.trim()
  if (!trimmed) return loadMobileRecentPhones(ownerId)
  const current = await loadMobileRecentPhones(ownerId)
  const next = [trimmed, ...current.filter((item) => item !== trimmed)].slice(0, MAX_ITEMS)
  await writeList(safeKey('finvault.util.phones', ownerId), next)
  return next
}

export function loadMobileSavedBills(ownerId?: string): Promise<MobileSavedBill[]> {
  return readList<MobileSavedBill>(safeKey('finvault.util.bills', ownerId))
}

export async function saveMobileSavedBill(
  ownerId: string | undefined,
  bill: MobileSavedBill
): Promise<MobileSavedBill[]> {
  const provider = bill.provider.trim().toUpperCase()
  const customerCode = bill.customerCode.trim().toUpperCase()
  if (!provider || !customerCode) return loadMobileSavedBills(ownerId)
  const current = await loadMobileSavedBills(ownerId)
  const next = [
    { provider, customerCode },
    ...current.filter((item) => !(item.provider === provider && item.customerCode === customerCode)),
  ].slice(0, MAX_ITEMS)
  await writeList(safeKey('finvault.util.bills', ownerId), next)
  return next
}

