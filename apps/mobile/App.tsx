import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Linking,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { ApiError, createApiClient, type SessionData, type TokenStore } from '@finvault/api-client'
import { ProfileScreen, type ProfileApiPort } from './src/features/profile'
import { QrScreen, type QrApiPort, type QrCameraScannerPort } from './src/features/qr'
import {
  CashOutScreen,
  TopupScreen,
  type CashOutApiPort,
  type ExternalBrowserPort,
  type TopupApiPort
} from './src/features/funding'

type MobileUser = SessionData['user'] & {
  firstName?: string
}

type MobileSession = Omit<SessionData, 'user'> & {
  user: MobileUser
}

type NotificationList = {
  unreadCount: number
}

type ActiveTab = 'home' | 'profile' | 'qr' | 'topup' | 'cashout'

const TABS: { key: ActiveTab; label: string }[] = [
  { key: 'home', label: 'Trang chủ' },
  { key: 'profile', label: 'Hồ sơ' },
  { key: 'qr', label: 'Quét QR' },
  { key: 'topup', label: 'Nạp tiền' },
  { key: 'cashout', label: 'Rút tiền' }
]

const refreshTokenKey = 'finvault.refreshToken'
const useMock = process.env.EXPO_PUBLIC_USE_MOCK === 'true'
const baseURL = process.env.EXPO_PUBLIC_API_BASE_URL ||
  `http://10.0.2.2:${useMock ? '4010' : '3000'}/api`

let accessToken: string | null = null
let refreshToken: string | null = null
let userId: string | null = null
let persistRefreshToken: Promise<void> = Promise.resolve()
let storageError: Error | null = null
let sessionExpiredHandler: (() => void) | undefined

const tokenStore: TokenStore = {
  getAccessToken: () => accessToken,
  getRefreshToken: () => refreshToken,
  getUserId: () => userId,
  setSession: (session) => {
    accessToken = session.accessToken
    refreshToken = session.refreshToken ?? null
    userId = session.user.id
    if (refreshToken) {
      storageError = null
      const currentRefreshToken = refreshToken
      persistRefreshToken = SecureStore.setItemAsync(refreshTokenKey, currentRefreshToken)
        .catch((error: unknown) => {
          storageError = error instanceof Error ? error : new Error('Không thể lưu phiên đăng nhập an toàn.')
        })
    }
  },
  clear: () => {
    accessToken = null
    refreshToken = null
    userId = null
    storageError = null
    persistRefreshToken = SecureStore.deleteItemAsync(refreshTokenKey)
      .catch((error: unknown) => {
        storageError = error instanceof Error ? error : new Error('Không thể xóa phiên đăng nhập an toàn.')
      })
  }
}

const api = createApiClient({
  baseURL,
  platform: 'mobile',
  tokenStore,
  onSessionExpired: () => sessionExpiredHandler?.()
})

const manualQrCameraPort: QrCameraScannerPort = {
  getPermissionStatus: async () => 'granted',
  requestPermission: async () => 'granted'
}

const externalBrowserPort: ExternalBrowserPort = {
  openUrl: async (url: string) => {
    await Linking.openURL(url)
  }
}

function toVietnameseError(error: unknown): string {
  if (error instanceof ApiError) return error.message
  return 'Không thể kết nối máy chủ. Vui lòng thử lại.'
}

function ManualQrPreviewInput({ onBarcodeScanned }: { onBarcodeScanned: (rawData: string) => void }) {
  const [rawQr, setRawQr] = useState('')
  return (
    <View style={styles.manualQrBox}>
      <Text style={styles.mutedLeft}>
        Chế độ test trước khi Đạt gắn camera native (D07): dán chuỗi QR Merchant hoặc JSON QR Login bên dưới.
      </Text>
      <TextInput
        autoCapitalize="none"
        autoCorrect={false}
        multiline
        onChangeText={setRawQr}
        placeholder='Ví dụ: {"qrId":"...","nonce":"..."} hoặc token QR điểm bán'
        style={[styles.input, styles.multilineInput]}
        value={rawQr}
      />
      <TouchableOpacity
        disabled={!rawQr.trim()}
        onPress={() => onBarcodeScanned(rawQr.trim())}
        style={[styles.button, !rawQr.trim() && styles.disabled]}
      >
        <Text style={styles.buttonText}>Gửi mã QR để xác minh</Text>
      </TouchableOpacity>
    </View>
  )
}

export default function App() {
  const [session, setSession] = useState<MobileSession | null>(null)
  const [activeTab, setActiveTab] = useState<ActiveTab>('home')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [unreadCount, setUnreadCount] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [retryRestore, setRetryRestore] = useState(false)
  const mountedRef = useRef(true)

  const profileApi = useMemo<ProfileApiPort>(() => ({
    getMe: (signal) => api.users.getMe(signal),
    getByAuth: (authId, signal) => api.users.getByAuth(authId, signal),
    updateProfile: (authId, payload, signal) => api.users.updateProfile(authId, payload, signal),
    getMyKyc: (signal) => api.users.getMyKyc(signal),
    submitKyc: (body, signal) => api.users.submitKyc(body, signal)
  }), [])

  const qrApi = useMemo<QrApiPort>(() => ({
    verifyMerchantQr: (token, signal) => api.merchants.verifyQr(token, signal),
    confirmQrLogin: (payload, signal) => api.auth.confirmQr(payload, signal),
    p2pQuote: (payload, signal) => api.payments.p2pQuote(payload, signal),
    p2pCheckout: (payload, key, signal) => api.payments.p2pCheckout(payload, key, signal),
    verifyPin: (payload) => api.pin.verify(payload),
    confirmPayment: (id, token, signal) => api.payments.confirm(id, token, signal),
    getPaymentById: (id, signal) => api.payments.getById(id, signal)
  }), [])

  const topupApi = useMemo<TopupApiPort>(() => ({
    createTopup: (amount, key, signal) => api.topups.create(amount, key, signal),
    getTopup: (id, signal) => api.topups.getById(id, signal),
    listTopups: (signal) => api.topups.list(signal)
  }), [])

  const cashOutApi = useMemo<CashOutApiPort>(() => ({
    createCashOut: (input, key, signal) => api.cashout.create(input, key, signal),
    confirmCashOut: (id, token, signal) => api.cashout.confirm(id, token, signal),
    getCashOut: (id, signal) => api.cashout.getById(id, signal),
    verifyPin: (payload) => api.pin.verify(payload)
  }), [])

  const restoreSession = useCallback(async (stored?: string | null) => {
    try {
      const storedRefreshToken = stored === undefined ? await SecureStore.getItemAsync(refreshTokenKey) : stored
      if (!storedRefreshToken) return
      refreshToken = storedRefreshToken
      const restored = await api.auth.refresh<MobileSession>()
      await persistRefreshToken
      if (storageError) throw storageError
      if (mountedRef.current) setSession(restored)
    } catch (error) {
      const expired = error instanceof ApiError && error.code === 'SESSION_EXPIRED'
      if (expired) {
        tokenStore.clear()
        await persistRefreshToken
      }
      if (mountedRef.current) {
        setSession(null)
        setErrorMessage(expired
          ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
          : 'Không thể kết nối máy chủ. Vui lòng thử lại.')
        setRetryRestore(!expired)
      }
    } finally {
      if (mountedRef.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    sessionExpiredHandler = () => {
      setSession(null)
      setActiveTab('home')
      setUnreadCount(null)
      setErrorMessage('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')
      setRetryRestore(false)
    }

    let active = true
    void SecureStore.getItemAsync(refreshTokenKey).then((stored) => {
      if (active) void restoreSession(stored)
    }, () => {
      if (active) { setLoading(false); setRetryRestore(true); setErrorMessage('Không thể khôi phục phiên đăng nhập. Vui lòng thử lại.') }
    })
    return () => {
      active = false
      mountedRef.current = false
      sessionExpiredHandler = undefined
    }
  }, [restoreSession])

  useEffect(() => {
    if (!session) return

    let active = true
    void api.notifications.list<NotificationList>()
      .then((result) => {
        if (active) setUnreadCount(result.unreadCount)
      })
      .catch((error: unknown) => {
        if (active) setErrorMessage(toVietnameseError(error))
      })

    return () => {
      active = false
    }
  }, [session])

  const signIn = async () => {
    setSubmitting(true)
    setErrorMessage('')
    setRetryRestore(false)
    try {
      const signedIn = await api.auth.signIn<MobileSession>({ username, password })
      await persistRefreshToken
      if (storageError) throw storageError
      setUnreadCount(null)
      setActiveTab('home')
      setSession(signedIn)
      setPassword('')
    } catch (error) {
      const message = storageError?.message ?? toVietnameseError(error)
      if (storageError) {
        tokenStore.clear()
        await persistRefreshToken
      }
      setErrorMessage(message)
    } finally {
      setSubmitting(false)
    }
  }

  const signOut = async () => {
    setErrorMessage('')
    try {
      await api.auth.signOut()
      await persistRefreshToken
      if (storageError) throw storageError
      setSession(null)
      setActiveTab('home')
      setUnreadCount(null)
    } catch (error) {
      await persistRefreshToken
      setErrorMessage(storageError?.message ?? toVietnameseError(error))
      setSession(null)
      setActiveTab('home')
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Đang khôi phục phiên đăng nhập...</Text>
      </SafeAreaView>
    )
  }

  if (session) {
    return (
      <SafeAreaView style={styles.shell}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>FinVault Mobile</Text>
          <TouchableOpacity onPress={() => void signOut()} style={styles.logoutChip}>
            <Text style={styles.logoutChipText}>Đăng xuất</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.tabBar}>
          {TABS.map((tab) => (
            <TouchableOpacity
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={[styles.tabItem, activeTab === tab.key && styles.tabItemActive]}
            >
              <Text style={[styles.tabText, activeTab === tab.key && styles.tabTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.content}>
          {activeTab === 'home' ? (
            <ScrollView contentContainerStyle={styles.scrollBody}>
              <View style={styles.card}>
                <Text style={styles.title}>Xin chào {session.user.firstName || session.user.id}</Text>
                <Text style={styles.body}>
                  Thông báo chưa đọc: {unreadCount === null ? 'Đang tải...' : unreadCount}
                </Text>
                <Text style={styles.mutedLeft}>API: {baseURL}</Text>
                {errorMessage ? <Text style={styles.error}>{errorMessage}</Text> : null}
                <View style={styles.quickGrid}>
                  <TouchableOpacity style={styles.quickBtn} onPress={() => setActiveTab('profile')}>
                    <Text style={styles.quickBtnText}>Hồ sơ & KYC</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.quickBtn} onPress={() => setActiveTab('qr')}>
                    <Text style={styles.quickBtnText}>Quét QR</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.quickBtn} onPress={() => setActiveTab('topup')}>
                    <Text style={styles.quickBtnText}>Nạp VNPAY</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.quickBtn} onPress={() => setActiveTab('cashout')}>
                    <Text style={styles.quickBtnText}>Rút tiền (Mô phỏng)</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>
          ) : null}

          {activeTab === 'profile' ? (
            <ProfileScreen api={profileApi} authUserId={session.user.id} />
          ) : null}

          {activeTab === 'qr' ? (
            <ScrollView contentContainerStyle={styles.scrollBody}>
              <QrScreen
                api={qrApi}
                camera={manualQrCameraPort}
                onReturnToWallet={() => setActiveTab('home')}
                renderCameraView={({ onBarcodeScanned }) => (
                  <ManualQrPreviewInput onBarcodeScanned={onBarcodeScanned} />
                )}
              />
            </ScrollView>
          ) : null}

          {activeTab === 'topup' ? (
            <ScrollView contentContainerStyle={styles.scrollBody}>
              <TopupScreen
                api={topupApi}
                browser={externalBrowserPort}
                onReturnToWallet={() => setActiveTab('home')}
              />
            </ScrollView>
          ) : null}

          {activeTab === 'cashout' ? (
            <ScrollView contentContainerStyle={styles.scrollBody}>
              <CashOutScreen
                api={cashOutApi}
                authUserId={session.user.id}
                onReturnToWallet={() => setActiveTab('home')}
              />
            </ScrollView>
          ) : null}
        </View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Đăng nhập FinVault</Text>
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={setUsername}
          placeholder="Tên đăng nhập"
          style={styles.input}
          value={username}
        />
        <TextInput
          onChangeText={setPassword}
          placeholder="Mật khẩu"
          secureTextEntry
          style={styles.input}
          value={password}
        />
        {errorMessage ? <Text style={styles.error}>{errorMessage}</Text> : null}
        {retryRestore ? (
          <TouchableOpacity
            disabled={loading}
            onPress={() => { setLoading(true); setErrorMessage(''); setRetryRestore(false); void restoreSession() }}
            style={[styles.button, loading && styles.disabled]}
          >
            <Text style={styles.buttonText}>{loading ? 'Đang thử lại...' : 'Thử lại'}</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          disabled={submitting || !username || !password}
          onPress={() => void signIn()}
          style={[styles.button, (submitting || !username || !password) && styles.disabled]}
        >
          <Text style={styles.buttonText}>{submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}</Text>
        </TouchableOpacity>
        <Text style={styles.muted}>
          {useMock ? 'Đang dùng mock API' : 'Kết nối Gateway'} · {baseURL}
        </Text>
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    backgroundColor: '#f4f7fb',
    flex: 1,
    justifyContent: 'center',
    padding: 24
  },
  shell: {
    backgroundColor: '#f4f7fb',
    flex: 1
  },
  header: {
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderBottomColor: '#e2e8f0',
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12
  },
  headerTitle: {
    color: '#14243a',
    fontSize: 18,
    fontWeight: '700'
  },
  logoutChip: {
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  logoutChipText: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '600'
  },
  tabBar: {
    backgroundColor: '#ffffff',
    borderBottomColor: '#e2e8f0',
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8
  },
  tabItem: {
    alignItems: 'center',
    borderRadius: 8,
    flex: 1,
    paddingVertical: 8
  },
  tabItemActive: {
    backgroundColor: '#dbeafe'
  },
  tabText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '600'
  },
  tabTextActive: {
    color: '#1456c0'
  },
  content: {
    flex: 1
  },
  scrollBody: {
    gap: 16,
    padding: 16
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    gap: 14,
    maxWidth: 440,
    padding: 20,
    width: '100%'
  },
  title: {
    color: '#14243a',
    fontSize: 22,
    fontWeight: '700'
  },
  body: {
    color: '#334155',
    fontSize: 16
  },
  quickGrid: {
    gap: 10,
    marginTop: 6
  },
  quickBtn: {
    alignItems: 'center',
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe',
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 12
  },
  quickBtnText: {
    color: '#1456c0',
    fontSize: 15,
    fontWeight: '600'
  },
  manualQrBox: {
    gap: 10
  },
  input: {
    borderColor: '#cbd5e1',
    borderRadius: 8,
    borderWidth: 1,
    fontSize: 15,
    padding: 12
  },
  multilineInput: {
    minHeight: 84,
    textAlignVertical: 'top'
  },
  button: {
    alignItems: 'center',
    backgroundColor: '#1456c0',
    borderRadius: 8,
    padding: 14
  },
  disabled: {
    opacity: 0.5
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600'
  },
  error: {
    color: '#b42318'
  },
  muted: {
    color: '#64748b',
    fontSize: 12,
    textAlign: 'center'
  },
  mutedLeft: {
    color: '#64748b',
    fontSize: 12
  }
})
