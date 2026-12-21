export function formatVnd(value: string): string {
  if (!/^\d+(\.0+)?$/.test(value)) throw new TypeError('Expected a non-negative integer VND amount')
  // Group the original digits: native Intl implementations may coerce BigInt to Number.
  const integer = value.split('.')[0].replace(/^0+(?=\d)/, '')
  return `${integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.')} ₫`
}

export function toUnsignedUpperName(value?: string | null): string {
  if (!value) return ''
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
}
