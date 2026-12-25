import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, History, Search, X } from 'lucide-react'

export interface SearchServiceItem {
  label: string
  description: string
  to: string
  keywords: string[]
}

const SERVICE_ITEMS: SearchServiceItem[] = [
  {
    label: 'Tổng quan ví',
    description: 'Xem số dư, hạn mức và giao dịch gần đây',
    to: '/app',
    keywords: ['tong quan', 'trang chu', 'so du', 'vi', 'dashboard'],
  },
  {
    label: 'Chuyển tiền P2P',
    description: 'Chuyển tiền nhanh theo SĐT hoặc email',
    to: '/app/transfer',
    keywords: ['chuyen tien', 'gui tien', 'p2p', 'chuyen khoan', 'transfer'],
  },
  {
    label: 'Nạp tiền vào ví',
    description: 'Nạp qua VNPAY Sandbox hoặc payOS VietQR',
    to: '/app/topup',
    keywords: ['nap tien', 'topup', 'vnpay', 'payos', 'vietqr', 'nap vi'],
  },
  {
    label: 'Rút tiền về ngân hàng',
    description: 'Rút tiền từ ví FinVault về tài khoản ngân hàng',
    to: '/app/withdraw',
    keywords: ['rut tien', 'withdraw', 'cashout', 'ngan hang', 'bank'],
  },
  {
    label: 'Thanh toán hóa đơn & Nạp ĐT',
    description: 'Đóng tiền điện, nước, Internet và nạp điện thoại',
    to: '/app/utilities',
    keywords: ['hoa don', 'dien', 'nuoc', 'internet', 'evn', 'nap dien thoai', 'the cao', 'tien ich'],
  },
  {
    label: 'Đặt vé xe & Vé máy bay',
    description: 'Đặt vé xe khách, máy bay và thanh toán bằng ví FinVault',
    to: '/app/travel',
    keywords: ['ve xe', 've may bay', 'dat ve', 'may bay', 'xe khach', 'du lich', 'travel'],
  },
  {
    label: 'Lịch sử giao dịch',
    description: 'Tra cứu sao kê và biên lai giao dịch',
    to: '/app/transactions',
    keywords: ['lich su', 'sao ke', 'giao dich', 'bien lai', 'transactions'],
  },
  {
    label: 'Hồ sơ & KYC',
    description: 'Cập nhật thông tin, định danh KYC và đổi mã PIN',
    to: '/app/profile',
    keywords: ['ho so', 'kyc', 'ma pin', 'ca nhan', 'profile', 'xac thuc'],
  },
  {
    label: 'Thông báo',
    description: 'Xem biến động số dư và cập nhật hệ thống',
    to: '/app/notifications',
    keywords: ['thong bao', 'notifications', 'chuong'],
  },
  {
    label: 'Cổng đối tác (Merchant)',
    description: 'Quản lý điểm bán, QR thanh toán và API Key',
    to: '/merchant',
    keywords: ['doi tac', 'merchant', 'cua hang', 'diem ban', 'api key', 'qr'],
  },
]

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

export function HeaderSearchBar({ isAdmin = false }: { isAdmin?: boolean }) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const items = useMemo(() => {
    if (!isAdmin) return SERVICE_ITEMS
    return [
      ...SERVICE_ITEMS,
      {
        label: 'Quản trị Admin',
        description: 'Duyệt KYC, duyệt đối tác và đối soát hệ thống',
        to: '/admin',
        keywords: ['admin', 'quan tri', 'duyet', 'doi soat'],
      },
    ]
  }, [isAdmin])

  const trimmed = query.trim()
  const normalizedQuery = normalizeText(trimmed)

  const matchedServices = useMemo(() => {
    if (!normalizedQuery) return items.slice(0, 5)
    return items.filter((item) => {
      const haystack = normalizeText(`${item.label} ${item.description} ${item.keywords.join(' ')}`)
      return haystack.includes(normalizedQuery)
    })
  }, [items, normalizedQuery])

  useEffect(() => {
    const onOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onOutside)
    return () => document.removeEventListener('mousedown', onOutside)
  }, [])

  const goTo = (path: string) => {
    setOpen(false)
    setQuery('')
    navigate(path)
  }

  const goToTransactionSearch = () => {
    const path = trimmed ? `/app/transactions?q=${encodeURIComponent(trimmed)}` : '/app/transactions'
    setOpen(false)
    navigate(path)
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setOpen(false)
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      if (!trimmed) return
      if (matchedServices.length > 0) {
        goTo(matchedServices[0].to)
      } else {
        goToTransactionSearch()
      }
    }
  }

  return (
    <div ref={containerRef} className="relative hidden sm:block w-64 md:w-80">
      <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
      <input
        type="text"
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
        }}
        onKeyDown={handleKeyDown}
        aria-label="Tìm giao dịch, dịch vụ"
        placeholder="Tìm giao dịch, dịch vụ..."
        className="h-9 w-full rounded-lg border border-input bg-card pl-9 pr-8 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
      />
      {query && (
        <button
          type="button"
          aria-label="Xóa từ khóa tìm kiếm"
          onClick={() => {
            setQuery('')
            setOpen(true)
          }}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer p-0.5"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}

      {open && (
        <div
          role="listbox"
          aria-label="Gợi ý tìm kiếm"
          className="absolute left-0 right-0 top-11 z-50 rounded-xl border border-border bg-popover p-1.5 shadow-lg space-y-1"
        >
          {matchedServices.length > 0 ? (
            <div className="space-y-0.5">
              <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {trimmed ? 'Dịch vụ phù hợp' : 'Truy cập nhanh'}
              </p>
              {matchedServices.slice(0, 5).map((item) => (
                <button
                  key={item.to}
                  type="button"
                  role="option"
                  onClick={() => goTo(item.to)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-muted transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">{item.label}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{item.description}</p>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                </button>
              ))}
            </div>
          ) : (
            <p className="px-2.5 py-1.5 text-[11px] text-muted-foreground">
              Không thấy dịch vụ tên “{trimmed}”.
            </p>
          )}

          {trimmed && (
            <button
              type="button"
              role="option"
              onClick={goToTransactionSearch}
              className="flex w-full items-center gap-2 rounded-lg border-t border-border/60 px-2.5 py-2 text-left hover:bg-primary/10 text-primary transition-colors cursor-pointer"
            >
              <History className="h-3.5 w-3.5 shrink-0" />
              <span className="text-xs font-medium truncate">
                Tìm “{trimmed}” trong Lịch sử giao dịch
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  )
}

