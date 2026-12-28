import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import { TextField } from '../../components/TextField'
import { colors, radii, spacing, typography } from '../../theme/tokens'
import {
  extractMerchantError,
  mobileMerchantApi,
  type CreatedApiKey,
  type MerchantRecord,
  type MerchantWallet,
  type Outlet,
} from './merchant.api'

export type MerchantView = 'portal' | 'register'

type Props = {
  view?: MerchantView
  onBack?: () => void
}

export function MerchantScreen({ view = 'portal', onBack }: Props) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [merchant, setMerchant] = useState<MerchantRecord | null>(null)
  const [wallet, setWallet] = useState<MerchantWallet | null>(null)
  const [outlets, setOutlets] = useState<Outlet[]>([])
  const [createdKey, setCreatedKey] = useState<CreatedApiKey | null>(null)
  const [qrText, setQrText] = useState<string | null>(null)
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
        const [w, o] = await Promise.all([
          mobileMerchantApi.getWallet(me.id).catch(() => null),
          mobileMerchantApi.listOutlets(me.id).catch(() => ({ content: [] })),
        ])
        setWallet(w)
        setOutlets(o.content ?? [])
      } else {
        setWallet(null)
        setOutlets([])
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
      await load()
    } catch (e) {
      setError(extractMerchantError(e, 'Tạo điểm bán thất bại'))
    } finally {
      setBusy(false)
    }
  }

  const handleCreateApiKey = async () => {
    if (!merchant) return
    setBusy(true)
    setError(null)
    try {
      const key = await mobileMerchantApi.createApiKey(merchant.id)
      setCreatedKey(key)
    } catch (e) {
      setError(extractMerchantError(e, 'Tạo API Key thất bại'))
    } finally {
      setBusy(false)
    }
  }

  const handleShowQr = async (outletId: string) => {
    if (!merchant) return
    setBusy(true)
    setError(null)
    try {
      const qr = await mobileMerchantApi.getOutletQr(merchant.id, outletId)
      setQrText(qr.qrPayload || qr.qrString || JSON.stringify(qr))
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
            <Text style={styles.body}>Trạng thái: <Text style={styles.bold}>{merchant.status}</Text></Text>
            {merchant.taxId ? <Text style={styles.muted}>MST: {merchant.taxId}</Text> : null}
            {merchant.bankAccount ? <Text style={styles.muted}>TK ngân hàng: {merchant.bankAccount}</Text> : null}
          </View>

          {merchant.status === 'APPROVED' ? (
            <>
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Ví Merchant</Text>
                <Text style={styles.balance}>
                  {wallet ? `${Number(wallet.balance).toLocaleString('vi-VN')} ${wallet.currency || 'VND'}` : 'Chưa có dữ liệu'}
                </Text>
              </View>

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Điểm bán (Outlets: {outlets.length})</Text>
                {outlets.map((o, idx) => (
                  <View key={o.id || `outlet-${idx}`} style={styles.rowItem}>
                    <View style={styles.rowInfo}>
                      <Text style={styles.bold}>{o.name}</Text>
                      <Text style={styles.muted}>Mã: {o.code}</Text>
                    </View>
                    <Button label="QR" variant="secondary" disabled={busy} onPress={() => void handleShowQr(o.id)} />
                  </View>
                ))}
                {qrText ? (
                  <View style={styles.qrBox}>
                    <Text style={styles.bold}>Mã QR Outlet:</Text>
                    <Text selectable style={styles.mono}>{qrText}</Text>
                  </View>
                ) : null}

                <Text style={[styles.sectionTitle, { marginTop: spacing.md }]}>Thêm điểm bán mới</Text>
                <TextField label="Tên điểm bán *" value={outletName} onChangeText={setOutletName} placeholder="VD: Chi nhánh Q1" />
                <TextField label="Mã điểm bán *" value={outletCode} onChangeText={setOutletCode} placeholder="VD: CN_Q1" />
                <TextField label="Địa chỉ" value={outletAddress} onChangeText={setOutletAddress} placeholder="Tùy chọn" />
                <Button label="Tạo điểm bán" variant="secondary" loading={busy} onPress={() => void handleCreateOutlet()} />
              </View>

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>API Keys</Text>
                <Button label="Tạo API Key mới" variant="secondary" loading={busy} onPress={() => void handleCreateApiKey()} />
                {createdKey ? (
                  <View style={styles.qrBox}>
                    <Text style={styles.bold}>Key mới (chỉ hiện 1 lần):</Text>
                    <Text selectable style={styles.mono}>{createdKey.key}</Text>
                  </View>
                ) : null}
              </View>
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
  sectionTitle: { ...typography.sectionTitle, color: colors.text },
  body: { ...typography.body, color: colors.text },
  muted: { ...typography.caption, color: colors.textMuted },
  bold: { fontWeight: '600', color: colors.text },
  balance: { fontSize: 22, fontWeight: '700', color: colors.primary },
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
  mono: { fontFamily: 'monospace', fontSize: 12, color: colors.text },
})
