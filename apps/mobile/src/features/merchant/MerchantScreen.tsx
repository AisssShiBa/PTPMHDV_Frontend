import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { Button } from '../../components/Button'
import { QrCodeSvg } from '../../components/QrCodeSvg'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import { TextField } from '../../components/TextField'
import { mobileSessionStore } from '../../lib/api'
import { syncWalletAfterOrder } from '../wallet'
import { colors, radii, spacing, typography } from '../../theme/tokens'
import {
  extractMerchantError,
  mobileMerchantApi,
  type MerchantRecord,
  type MerchantSettlementSummary,
  type MerchantWallet,
  type Outlet,
} from './merchant.api'

export type MerchantView = 'portal' | 'register'

type Props = {
  view?: MerchantView
  onBack?: () => void
}

const STATUS_LABELS: Record<string, string> = {
  APPROVED: 'Đã phê duyệt',
  PENDING: 'Chờ duyệt',
  REJECTED: 'Bị từ chối',
  SUSPENDED: 'Tạm ngưng',
}

const MOBILE_BANKS = [
  'Vietcombank',
  'MB Bank',
  'Techcombank',
  'BIDV',
  'VietinBank',
  'ACB',
  'VPBank',
  'TPBank',
  'Agribank',
  'Sacombank',
  'HDBank',
  'Nam A Bank',
] as const

export function MerchantScreen({ view = 'portal', onBack }: Props) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [merchant, setMerchant] = useState<MerchantRecord | null>(null)
  const [wallet, setWallet] = useState<MerchantWallet | null>(null)
  const [outlets, setOutlets] = useState<Outlet[]>([])
  const [settlements, setSettlements] = useState<MerchantSettlementSummary | null>(null)
  const [showCreateOutlet, setShowCreateOutlet] = useState(false)
  const [showWithdraw, setShowWithdraw] = useState(false)
  const [withdrawStep, setWithdrawStep] = useState<'form' | 'pin'>('form')
  const [withdrawDest, setWithdrawDest] = useState<'PERSONAL_WALLET' | 'BANK_ACCOUNT'>('PERSONAL_WALLET')
  const [withdrawBankName, setWithdrawBankName] = useState<string>('Vietcombank')
  const [withdrawBankAccount, setWithdrawBankAccount] = useState('')
  const [withdrawAmount, setWithdrawAmount] = useState('')
  const [withdrawPin, setWithdrawPin] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [qrData, setQrData] = useState<{ token: string; outletName: string; outletCode: string } | null>(null)
  const [busy, setBusy] = useState(false)

  // Register form state (matches backend merchant-service: businessName, taxId, bankAccount)
  const [businessName, setBusinessName] = useState('')
  const [taxId, setTaxId] = useState('')
  const [bankAccount, setBankAccount] = useState('')

  // Outlet form state
  const [outletName, setOutletName] = useState('')
  const [outletCode, setOutletCode] = useState('')
  const [outletAddress, setOutletAddress] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const me = await mobileMerchantApi.getMyMerchant()
      setMerchant(me)
      if (me && me.status === 'APPROVED') {
        const [w, o, st] = await Promise.all([
          mobileMerchantApi.getWallet(me.id).catch(() => null),
          mobileMerchantApi.listOutlets(me.id).catch(() => ({ content: [] })),
          mobileMerchantApi.getSettlements(me.id).catch(() => null),
        ])
        setWallet(w)
        setOutlets(o.content ?? [])
        setSettlements(st)
      } else {
        setWallet(null)
        setOutlets([])
        setSettlements(null)
      }
    } catch (e) {
      setError(extractMerchantError(e, 'Không thể tải thông tin Merchant'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => load())
  }, [load])

  const handleRegister = async () => {
    if (!businessName.trim()) {
      setError('Vui lòng nhập tên thương hiệu')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const created = await mobileMerchantApi.registerMerchant({
        businessName: businessName.trim(),
        ...(taxId.trim() ? { taxId: taxId.trim() } : {}),
        ...(bankAccount.trim() ? { bankAccount: bankAccount.trim() } : {}),
      })
      setMerchant(created)
    } catch (e) {
      setError(extractMerchantError(e, 'Đăng ký Merchant thất bại'))
    } finally {
      setBusy(false)
    }
  }

  const handleCreateOutlet = async () => {
    if (!merchant || !outletName.trim() || !outletCode.trim()) {
      setError('Vui lòng nhập tên và mã điểm bán')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await mobileMerchantApi.createOutlet(merchant.id, {
        name: outletName.trim(),
        code: outletCode.trim(),
        address: outletAddress.trim() || undefined,
      })
      setOutletName('')
      setOutletCode('')
      setOutletAddress('')
      setShowCreateOutlet(false)
      await load()
    } catch (e) {
      setError(extractMerchantError(e, 'Tạo điểm bán thất bại'))
    } finally {
      setBusy(false)
    }
  }

  const handleContinueWithdrawToPin = () => {
    const cleanAmount = withdrawAmount.trim()
    if (!/^[1-9]\d{0,11}$/.test(cleanAmount) || BigInt(cleanAmount) < 10_000n) {
      setError('Số tiền rút tối thiểu là 10.000 ₫')
      return
    }
    if (withdrawDest === 'BANK_ACCOUNT' && withdrawBankAccount.trim().length < 6) {
      setError('Vui lòng nhập số tài khoản ngân hàng (tối thiểu 6 ký tự)')
      return
    }
    setError(null)
    setWithdrawPin('')
    setWithdrawStep('pin')
  }

  const handleWithdraw = async () => {
    if (!merchant) return
    const cleanAmount = withdrawAmount.trim()
    if (!/^\d{6}$/.test(withdrawPin)) {
      setError('Mã PIN giao dịch phải gồm đúng 6 chữ số')
      return
    }
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const res = await mobileMerchantApi.withdrawFunds(merchant.id, {
        amount: cleanAmount,
        destinationType: withdrawDest,
        ...(withdrawDest === 'BANK_ACCOUNT'
          ? { bankName: withdrawBankName, bankAccount: withdrawBankAccount.trim() }
          : {}),
        pin: withdrawPin,
      })
      setShowWithdraw(false)
      setWithdrawStep('form')
      setWithdrawAmount('')
      setWithdrawPin('')
      setNotice(`Đã rút ${Number(res.settlement.netAmount).toLocaleString('vi-VN')} ₫ tới ${res.settlement.destination}`)
      if (withdrawDest === 'PERSONAL_WALLET') {
        const ownerId = mobileSessionStore.getUserId()
        if (ownerId) {
          void syncWalletAfterOrder(ownerId, { reason: 'merchant' }, {
            walletDeps: { getOwnerId: mobileSessionStore.getUserId },
          })
        }
      }
      await load()
    } catch (e) {
      setError(extractMerchantError(e, 'Rút tiền từ ví Merchant thất bại'))
    } finally {
      setBusy(false)
    }
  }

  const handleShowQr = async (outlet: Outlet) => {
    if (!merchant) return
    setBusy(true)
    setError(null)
    try {
      const qr = (await mobileMerchantApi.getOutletQr(merchant.id, outlet.id)) as {
        token?: string
        qrPayload?: string
        qrString?: string
      }
      const token = qr.token || qr.qrPayload || qr.qrString || ''
      if (!token) {
        setError('Không lấy được dữ liệu mã QR hợp lệ')
        return
      }
      setQrData({
        token,
        outletName: outlet.name,
        outletCode: outlet.code,
      })
    } catch (e) {
      setError(extractMerchantError(e, 'Không lấy được mã QR'))
    } finally {
      setBusy(false)
    }
  }

  const title = !merchant || view === 'register' ? 'Đăng ký Merchant' : 'Cổng Merchant'

  return (
    <Screen header={<ScreenHeader title={title} onBack={onBack} badge={false} />}>
      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.primary} size="large" />
          <Text style={styles.muted}>Đang tải thông tin Merchant...</Text>
        </View>
      ) : null}

      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}

      {notice ? (
        <Text style={[styles.body, { color: colors.primary, fontWeight: '600' }]}>
          {notice}
        </Text>
      ) : null}

      {!loading && !merchant ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Thông tin đăng ký Merchant</Text>
          <TextField label="Tên thương hiệu *" value={businessName} onChangeText={setBusinessName} placeholder="VD: Cửa hàng FinVault" />
          <TextField label="Mã số thuế" value={taxId} onChangeText={setTaxId} placeholder="Tùy chọn (VD: 0123456789)" />
          <TextField label="Số tài khoản ngân hàng" value={bankAccount} onChangeText={setBankAccount} placeholder="Tùy chọn" />
          <Button label="Gửi đăng ký Merchant" loading={busy} loadingLabel="Đang gửi..." onPress={() => void handleRegister()} />
        </View>
      ) : null}

      {!loading && merchant ? (
        <>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{merchant.businessName}</Text>
            <Text style={styles.body}>
              Trạng thái: <Text style={styles.bold}>{STATUS_LABELS[merchant.status] || merchant.status}</Text>
            </Text>
            {merchant.taxId ? <Text style={styles.muted}>MST: {merchant.taxId}</Text> : null}
            {merchant.bankAccount ? <Text style={styles.muted}>TK ngân hàng: {merchant.bankAccount}</Text> : null}
          </View>

          {merchant.status === 'APPROVED' ? (
            <>
              <View style={styles.walletCard}>
                <View style={StyleSheet.absoluteFill} pointerEvents="none">
                  <Svg width="100%" height="100%" viewBox="0 0 400 200" preserveAspectRatio="none">
                    <Defs>
                      <LinearGradient id="merchantWalletGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <Stop offset="0" stopColor={colors.primary} />
                        <Stop offset="1" stopColor={colors.accent} />
                      </LinearGradient>
                    </Defs>
                    <Rect width={400} height={200} fill="url(#merchantWalletGrad)" />
                    <Circle cx={380} cy={190} r={70} fill={colors.surface} opacity={0.08} />
                    <Circle cx={310} cy={0} r={55} fill={colors.surface} opacity={0.08} />
                  </Svg>
                </View>
                <Text style={styles.walletCardTitle}>Ví doanh nghiệp (MERCHANT)</Text>
                <Text style={styles.walletCardBalance}>
                  {wallet ? `${Number(wallet.availableBalance ?? wallet.balance).toLocaleString('vi-VN')} ${wallet.currency || 'VND'}` : 'Chưa có dữ liệu'}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => {
                    setError(null)
                    setWithdrawPin('')
                    setWithdrawStep('form')
                    setWithdrawBankAccount(settlements?.bankAccount || merchant.bankAccount || '')
                    const avail = String(wallet?.availableBalance ?? wallet?.balance ?? '0').replace(/\.0+$/, '')
                    setWithdrawAmount(/^[1-9]\d*$/.test(avail) ? avail : '')
                    setShowWithdraw(true)
                  }}
                  style={({ pressed }) => [styles.walletActionBtn, pressed && { opacity: 0.85 }]}
                >
                  <Text style={styles.walletActionText}>Rút tiền nhanh</Text>
                </Pressable>
              </View>

              {settlements && settlements.history.length > 0 ? (
                <View style={styles.card}>
                  <Text style={styles.sectionTitle}>Lịch sử rút tiền gần đây</Text>
                  {settlements.history.slice(0, 5).map((item) => (
                    <View key={item.id} style={styles.rowItem}>
                      <View style={styles.rowInfo}>
                        <Text style={styles.bold}>
                          {item.mode === 'INSTANT_WALLET' ? 'Rút về ví cá nhân' : 'Rút về ngân hàng'}
                        </Text>
                        <Text style={styles.muted}>{item.destination}</Text>
                      </View>
                      <Text style={styles.bold}>
                        -{Number(item.netAmount).toLocaleString('vi-VN')} ₫
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}

              <Modal
                visible={showWithdraw}
                animationType="slide"
                onRequestClose={() => { if (!busy) { setShowWithdraw(false); setWithdrawStep('form') } }}
              >
                <Screen
                  header={
                    <ScreenHeader
                      title={withdrawStep === 'form' ? 'Rút tiền Ví Merchant' : 'Xác thực mã PIN'}
                      onBack={() => {
                        if (busy) return
                        if (withdrawStep === 'pin') {
                          setWithdrawStep('form')
                          setWithdrawPin('')
                          setError(null)
                        } else {
                          setShowWithdraw(false)
                        }
                      }}
                      badge={false}
                    />
                  }
                >
                  {withdrawStep === 'form' ? (
                    <View style={styles.card}>
                      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
                      <Text style={styles.bold}>Chọn đích nhận tiền</Text>
                      <Button
                        label={withdrawDest === 'PERSONAL_WALLET' ? '✓ Ví cá nhân FinVault (Tức thì · 0đ)' : 'Ví cá nhân FinVault (Tức thì · 0đ)'}
                        variant={withdrawDest === 'PERSONAL_WALLET' ? 'primary' : 'secondary'}
                        onPress={() => setWithdrawDest('PERSONAL_WALLET')}
                      />
                      <Button
                        label={withdrawDest === 'BANK_ACCOUNT' ? '✓ Tài khoản ngân hàng (Napas 24/7)' : 'Tài khoản ngân hàng (Napas 24/7)'}
                        variant={withdrawDest === 'BANK_ACCOUNT' ? 'primary' : 'secondary'}
                        onPress={() => setWithdrawDest('BANK_ACCOUNT')}
                      />
                      {withdrawDest === 'BANK_ACCOUNT' ? (
                        <View style={{ gap: spacing.xs }}>
                          <Text style={styles.bold}>Chọn ngân hàng</Text>
                          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs }}>
                            {MOBILE_BANKS.map((bank) => {
                              const active = withdrawBankName === bank
                              return (
                                <Pressable
                                  key={bank}
                                  onPress={() => setWithdrawBankName(bank)}
                                  style={[
                                    styles.bankChip,
                                    active && styles.bankChipActive,
                                  ]}
                                >
                                  <Text style={[styles.bankChipText, active && styles.bankChipTextActive]}>
                                    {bank}
                                  </Text>
                                </Pressable>
                              )
                            })}
                          </ScrollView>
                          <TextField
                            label="Số tài khoản ngân hàng"
                            keyboardType="number-pad"
                            value={withdrawBankAccount}
                            onChangeText={(val) => setWithdrawBankAccount(val.replace(/\s+/g, ''))}
                            placeholder="Nhập số tài khoản nhận tiền"
                          />
                        </View>
                      ) : null}
                      <TextField
                        label="Số tiền muốn rút (VND)"
                        keyboardType="number-pad"
                        value={withdrawAmount}
                        onChangeText={(val) => setWithdrawAmount(val.replace(/\D/g, '').slice(0, 12))}
                        placeholder="Tối thiểu 10.000"
                      />
                      <Button
                        label="Rút tiền"
                        onPress={handleContinueWithdrawToPin}
                      />
                      <Button label="Hủy" variant="secondary" onPress={() => setShowWithdraw(false)} />
                    </View>
                  ) : (
                    <View style={styles.card}>
                      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
                      <View style={styles.qrBox}>
                        <Text style={styles.muted}>
                          Đích nhận:{' '}
                          <Text style={styles.bold}>
                            {withdrawDest === 'PERSONAL_WALLET'
                              ? 'Ví cá nhân FinVault'
                              : `${withdrawBankName} · ${withdrawBankAccount.trim()}`}
                          </Text>
                        </Text>
                        <Text style={styles.muted}>
                          Số tiền rút:{' '}
                          <Text style={styles.bold}>
                            {Number(withdrawAmount || 0).toLocaleString('vi-VN')} ₫
                          </Text>
                        </Text>
                      </View>
                      <TextField
                        label="Mã PIN giao dịch (6 chữ số)"
                        keyboardType="number-pad"
                        maxLength={6}
                        password
                        value={withdrawPin}
                        onChangeText={(val) => setWithdrawPin(val.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Nhập 6 chữ số mã PIN"
                        disabled={busy}
                      />
                      <Button
                        label="Xác nhận chuyển tiền"
                        loading={busy}
                        loadingLabel="Đang xử lý…"
                        onPress={() => void handleWithdraw()}
                      />
                      <Button
                        label="Quay lại"
                        variant="secondary"
                        disabled={busy}
                        onPress={() => {
                          setWithdrawStep('form')
                          setWithdrawPin('')
                          setError(null)
                        }}
                      />
                    </View>
                  )}
                </Screen>
              </Modal>

              <View style={styles.card}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Điểm bán ({outlets.length})</Text>
                </View>
                {outlets.length === 0 ? (
                  <Text style={styles.muted}>Chưa có điểm bán nào. Bấm nút bên dưới để thêm điểm bán.</Text>
                ) : (
                  outlets.map((o, idx) => (
                    <View key={o.id || `outlet-${idx}`} style={styles.rowItem}>
                      <View style={styles.rowInfo}>
                        <Text style={styles.bold}>{o.name}</Text>
                        <Text style={styles.muted}>Mã: {o.code}</Text>
                      </View>
                      <Button label="Xem QR" variant="secondary" disabled={busy} onPress={() => void handleShowQr(o)} />
                    </View>
                  ))
                )}
                <Button
                  label="+ Thêm điểm bán"
                  disabled={busy}
                  onPress={() => {
                    setError(null)
                    setShowCreateOutlet(true)
                  }}
                />
              </View>

              <Modal
                visible={showCreateOutlet}
                animationType="slide"
                onRequestClose={() => { if (!busy) setShowCreateOutlet(false) }}
              >
                <Screen
                  header={
                    <ScreenHeader
                      title="Thêm điểm bán mới"
                      onBack={() => { if (!busy) setShowCreateOutlet(false) }}
                      badge={false}
                    />
                  }
                >
                  <View style={styles.card}>
                    {error ? (
                      <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
                    ) : null}
                    <TextField label="Tên điểm bán *" value={outletName} onChangeText={setOutletName} placeholder="VD: Chi nhánh Q1" disabled={busy} />
                    <TextField label="Mã điểm bán *" value={outletCode} onChangeText={setOutletCode} placeholder="VD: CN_Q1" disabled={busy} />
                    <TextField label="Địa chỉ" value={outletAddress} onChangeText={setOutletAddress} placeholder="Tùy chọn" disabled={busy} />
                    <Button label="Tạo điểm bán" loading={busy} loadingLabel="Đang tạo…" onPress={() => void handleCreateOutlet()} />
                    <Button label="Hủy" variant="secondary" disabled={busy} onPress={() => setShowCreateOutlet(false)} />
                  </View>
                </Screen>
              </Modal>

              <Modal
                visible={Boolean(qrData)}
                animationType="slide"
                onRequestClose={() => setQrData(null)}
              >
                <Screen
                  header={
                    <ScreenHeader
                      title="Mã QR điểm bán"
                      onBack={() => setQrData(null)}
                      badge={false}
                    />
                  }
                >
                  {qrData ? (
                    <View style={styles.qrPreview}>
                      <Text style={styles.sectionTitle}>{merchant.businessName}</Text>
                      <Text style={styles.bold}>{qrData.outletName} · {qrData.outletCode}</Text>
                      <View style={styles.qrFrame}>
                        <QrCodeSvg value={qrData.token} size={230} />
                      </View>
                      <Text style={[styles.muted, { textAlign: 'center' }]}>
                        Khách hàng mở App FinVault → Quét QR để thanh toán trực tiếp cho điểm bán này.
                      </Text>
                      <Button label="Đóng" variant="secondary" onPress={() => setQrData(null)} />
                    </View>
                  ) : null}
                </Screen>
              </Modal>
            </>
          ) : (
            <View style={styles.card}>
              <Text style={styles.muted}>
                Tài khoản Merchant đang ở trạng thái {merchant.status}. Vui lòng chờ Admin duyệt để sử dụng Ví Merchant, Outlet và API Key.
              </Text>
            </View>
          )}

          <Button label="Làm mới" variant="secondary" onPress={() => void load()} />
        </>
      ) : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  centered: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { ...typography.sectionTitle, color: colors.text },
  body: { ...typography.body, color: colors.text },
  muted: { ...typography.caption, color: colors.textMuted },
  bold: { fontWeight: '600', color: colors.text },
  balance: { fontSize: 22, fontWeight: '700', color: colors.primary },
  walletCard: {
    borderRadius: radii.card,
    overflow: 'hidden',
    padding: spacing.lg,
    gap: spacing.sm,
  },
  walletCardTitle: {
    ...typography.caption,
    color: colors.primaryForeground,
    opacity: 0.9,
    fontWeight: '600',
  },
  walletCardBalance: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.primaryForeground,
  },
  walletActionBtn: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderColor: 'rgba(255,255,255,0.35)',
    borderWidth: 1,
    borderRadius: radii.control,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.xs,
  },
  walletActionText: {
    ...typography.label,
    color: colors.primaryForeground,
    fontWeight: '700',
  },
  error: { ...typography.caption, color: colors.error },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowInfo: { flex: 1, paddingRight: spacing.sm },
  qrBox: {
    backgroundColor: colors.background,
    borderRadius: radii.control,
    padding: spacing.sm,
    gap: 4,
  },
  qrPreview: {
    alignItems: 'center',
    backgroundColor: colors.background,
    borderRadius: radii.card,
    padding: spacing.md,
    gap: spacing.sm,
  },
  qrFrame: {
    backgroundColor: '#FFFFFF',
    borderColor: colors.border,
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.md,
  },
  bankChip: {
    borderColor: colors.border,
    borderRadius: radii.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.background,
  },
  bankChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  bankChipText: {
    ...typography.caption,
    color: colors.text,
    fontWeight: '600',
  },
  bankChipTextActive: {
    color: '#FFFFFF',
  },
  mono: { fontFamily: 'monospace', fontSize: 12, color: colors.text },
})
