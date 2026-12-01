import { isValidVndMoneyString, WalletContractError } from './wallet.schema'
import type { LedgerDirection, LedgerEntryDto, LedgerPageDto } from './types'

const ISO_DATE_TIME_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/

export function isValidIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!ISO_DATE_TIME_REGEX.test(trimmed)) return false
  return !isNaN(Date.parse(trimmed))
}

/**
 * Validates and normalizes a single ledger entry from GET /api/wallets/me/ledger (Contract C02).
 * - Ledger ID is a non-empty string (BigInt serialized as decimal string on backend), NOT enforced as UUID.
 * - Money strings are validated as non-negative integer VND strings (with optional .00).
 * - Note is normalized to trimmed string or null.
 */
export function parseLedgerEntryDto(raw: unknown): LedgerEntryDto {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new WalletContractError(
      'INVALID_LEDGER_ENTRY',
      'Bản ghi lịch sử giao dịch không đúng định dạng.'
    )
  }

  const record = raw as Record<string, unknown>

  if (typeof record.id !== 'string' || record.id.trim().length === 0) {
    throw new WalletContractError(
      'INVALID_LEDGER_ID',
      'Mã bút toán lịch sử không hợp lệ.',
      'id'
    )
  }
  const id = record.id.trim()

  if (typeof record.transactionId !== 'string') {
    throw new WalletContractError(
      'INVALID_TRANSACTION_ID',
      'Mã giao dịch không hợp lệ.',
      'transactionId'
    )
  }
  const transactionId = record.transactionId.trim()

  if (typeof record.referenceId !== 'string') {
    throw new WalletContractError(
      'INVALID_REFERENCE_ID',
      'Mã tham chiếu giao dịch không hợp lệ.',
      'referenceId'
    )
  }
  const referenceId = record.referenceId.trim()

  if (record.direction !== 'CREDIT' && record.direction !== 'DEBIT') {
    throw new WalletContractError(
      'INVALID_DIRECTION',
      'Chiều biến động số dư không hợp lệ.',
      'direction'
    )
  }
  const direction: LedgerDirection = record.direction

  if (typeof record.transferType !== 'string' || record.transferType.trim().length === 0) {
    throw new WalletContractError(
      'INVALID_TRANSFER_TYPE',
      'Loại giao dịch sổ cái không hợp lệ.',
      'transferType'
    )
  }
  const transferType = record.transferType.trim()

  if (!isValidVndMoneyString(record.amount)) {
    throw new WalletContractError(
      'INVALID_LEDGER_AMOUNT',
      'Số tiền bút toán không đúng định dạng chuỗi VND.',
      'amount'
    )
  }
  const amount = record.amount

  if (!isValidVndMoneyString(record.balanceAfter)) {
    throw new WalletContractError(
      'INVALID_BALANCE_AFTER',
      'Số dư sau giao dịch không đúng định dạng chuỗi VND.',
      'balanceAfter'
    )
  }
  const balanceAfter = record.balanceAfter

  let note: string | null = null
  if (record.note === undefined || record.note === null) {
    note = null
  } else if (typeof record.note === 'string') {
    const trimmedNote = record.note.trim()
    note = trimmedNote.length > 0 ? trimmedNote : null
  } else {
    throw new WalletContractError(
      'INVALID_LEDGER_NOTE',
      'Ghi chú giao dịch không hợp lệ.',
      'note'
    )
  }

  if (!isValidIsoTimestamp(record.createdAt)) {
    throw new WalletContractError(
      'INVALID_CREATED_AT',
      'Thời gian giao dịch không đúng chuẩn ISO.',
      'createdAt'
    )
  }
  const createdAt = record.createdAt.trim()

  return {
    id,
    transactionId,
    transferType,
    direction,
    amount,
    balanceAfter,
    referenceId,
    note,
    createdAt,
  }
}

/**
 * Validates and normalizes unwrapped page payload { items, nextCursor } from GET /api/wallets/me/ledger.
 * Preserves exact item order returned by the server.
 */
export function parseLedgerPageDto(raw: unknown): LedgerPageDto {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new WalletContractError(
      'INVALID_LEDGER_RESPONSE',
      'Phản hồi lịch sử giao dịch không đúng định dạng.'
    )
  }

  const record = raw as Record<string, unknown>

  if (!Array.isArray(record.items)) {
    throw new WalletContractError(
      'INVALID_LEDGER_ITEMS',
      'Danh sách lịch sử giao dịch không đúng định dạng.',
      'items'
    )
  }

  const items = record.items.map((entry) => parseLedgerEntryDto(entry))

  let nextCursor: string | null = null
  if (record.nextCursor === undefined || record.nextCursor === null) {
    nextCursor = null
  } else if (typeof record.nextCursor === 'string') {
    const trimmedCursor = record.nextCursor.trim()
    nextCursor = trimmedCursor.length > 0 ? trimmedCursor : null
  } else {
    throw new WalletContractError(
      'INVALID_NEXT_CURSOR',
      'Con trỏ phân trang lịch sử không hợp lệ.',
      'nextCursor'
    )
  }

  return {
    items,
    nextCursor,
  }
}
