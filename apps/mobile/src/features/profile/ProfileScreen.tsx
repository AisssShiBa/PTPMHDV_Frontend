import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { ApiError } from '@finvault/api-client'
import {
  AlertCircle,
  Bell,
  Camera,
  ChevronRight,
  FileImage,
  IdCard,
  KeyRound,
  Lock,
  LogOut,
  MonitorSmartphone,
  QrCode,
  ShieldCheck
} from 'lucide-react-native'
import { api as sharedApi, mobileSessionStore } from '../../lib/api'
import { errorMessage as describeError } from '../../lib/errors'
import type { ScaffoldNavigation } from '../../lib/featureScaffold'
import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import { ScreenHeader } from '../../components/ScreenHeader'
import { TextField } from '../../components/TextField'
import { authApi } from '../auth/auth.api'
import { MyQrModal } from '../qr/MyQrModal'
import { PreviewCard, PreviewFields, PreviewLayout } from '../../components/PreviewLayout'
import { PreviewScenario } from '../../components/PreviewScenario'
import { featureStyles as s } from '../../theme/featureStyles'
import { colors, radii, spacing, typography } from '../../theme/tokens'
import { KycSection } from './KycSection'
import { ProfileForm } from './ProfileForm'
import { useProfilePreview } from './useProfilePreview'
import type {
  KycMediaPickerPort,
  KycStatus,
  KycTier,
  ProfileApiPort,
  ProfileView,
  UserKycStatus,
  UserProfile
} from './types'

const LIVE_TIER_LIMITS: Record<
  KycTier,
  { label: string; perTransfer: string; daily: string; monthly: string }
> = {
  0: {
    label: 'Cấp 0',
    perTransfer: '200.000 ₫',
    daily: '500.000 ₫',
    monthly: '2.000.000 ₫'
  },
  1: {
    label: 'Cấp 1',
    perTransfer: '10.000.000 ₫',
    daily: '20.000.000 ₫',
    monthly: '100.000.000 ₫'
  },
  2: {
    label: 'Cấp 2',
    perTransfer: '50.000.000 ₫',
    daily: '100.000.000 ₫',
    monthly: '500.000.000 ₫'
  }
}

const LIVE_KYC_BADGES: Record<KycStatus, string> = {
  NONE: 'Chưa xác thực',
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Bị từ chối'
}

export type ProfileScreenProps = {
  view?: ProfileView
  api?: ProfileApiPort
  picker?: KycMediaPickerPort
  authUserId?: string
} & ScaffoldNavigation

const defaultProfileApi: ProfileApiPort = {
  getMe: (signal) => sharedApi.users.getMe(signal),
  getByAuth: (authUserId, signal) => sharedApi.users.getByAuth(authUserId, signal),
  updateProfile: (authUserId, payload, signal) => sharedApi.users.updateProfile(authUserId, payload, signal),
  getMyKyc: (signal) => sharedApi.users.getMyKyc(signal),
  submitKyc: (body, signal) => sharedApi.users.submitKyc(body, signal),
  getKycDocument: (authUserId, signal) => sharedApi.users.getKycDocument(authUserId, signal),
  requestTier2Upgrade: (reason, signal) => sharedApi.users.requestTier2Upgrade(reason, signal)
}

export function ProfileScreen({ view, api, picker, authUserId, ...navigation }: ProfileScreenProps) {
  const activeOwnerId = authUserId ?? mobileSessionStore.getUserId() ?? undefined
  const shouldUseLive = Boolean(api || activeOwnerId || !view)

  if (shouldUseLive) {
    return (
      <LiveProfileScreen
        api={api ?? defaultProfileApi}
        authUserId={activeOwnerId}
        navigation={navigation}
        picker={picker}
        view={view}
      />
    )
  }

  return <PreviewProfileScreen view={view ?? 'account'} {...navigation} />
}

function LiveProfileScreen({
  api,
  picker,
  authUserId,
  view,
  navigation
}: {
  api: ProfileApiPort
  picker?: KycMediaPickerPort
  authUserId?: string
  view?: ProfileView
  navigation: ScaffoldNavigation
}) {
  const [state, setState] = useState<{
    ownerKey: string | undefined
    profile: UserProfile | null
    kycStatus: UserKycStatus | null
    loading: boolean
    errorMessage: string
  }>({
    ownerKey: authUserId,
    profile: null,
    kycStatus: null,
    loading: true,
    errorMessage: ''
  })
  const mountedRef = useRef(true)
  const activeOwnerRef = useRef(authUserId)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const fetchProfile = useCallback(async (requestedOwner: string | undefined, signal?: AbortSignal): Promise<boolean> => {
    try {
      const [loadedProfile, loadedKyc] = await Promise.all([
        requestedOwner ? api.getByAuth(requestedOwner, signal) : api.getMe(signal),
        api.getMyKyc(signal)
      ])
      if (!mountedRef.current || activeOwnerRef.current !== requestedOwner) return false
      setState({
        ownerKey: requestedOwner,
        profile: loadedProfile,
        kycStatus: loadedKyc,
        loading: false,
        errorMessage: ''
      })
      return true
    } catch (error) {
      if (signal?.aborted) return false
      if (!mountedRef.current || activeOwnerRef.current !== requestedOwner) return false
      setState((prev) => ({
        ownerKey: requestedOwner,
        profile: prev.ownerKey === requestedOwner ? prev.profile : null,
        kycStatus: prev.ownerKey === requestedOwner ? prev.kycStatus : null,
        loading: false,
        errorMessage: error instanceof ApiError
          ? error.message
          : 'Không thể tải hồ sơ người dùng. Vui lòng thử lại.'
      }))
      return false
    }
  }, [api])

  useEffect(() => {
    activeOwnerRef.current = authUserId
    const controller = new AbortController()
    void fetchProfile(authUserId, controller.signal)
    return () => controller.abort()
  }, [authUserId, fetchProfile])

  const [editingProfile, setEditingProfile] = useState(false)
  const [myQrOpen, setMyQrOpen] = useState(false)
  const [changingPassword, setChangingPassword] = useState(false)
  const [pwdPin, setPwdPin] = useState('')
  const [pwdNew, setPwdNew] = useState('')
  const [pwdConfirm, setPwdConfirm] = useState('')
  const [pwdBusy, setPwdBusy] = useState(false)
  const [pwdError, setPwdError] = useState('')
  const [pwdSuccess, setPwdSuccess] = useState('')
  const [forgotPinOpen, setForgotPinOpen] = useState(false)
  const [pinOtpSent, setPinOtpSent] = useState(false)
  const [pinOtp, setPinOtp] = useState('')
  const [newPinValue, setNewPinValue] = useState('')
  const [confirmNewPinValue, setConfirmNewPinValue] = useState('')
  const [forgotPinBusy, setForgotPinBusy] = useState(false)
  const [forgotPinError, setForgotPinError] = useState('')
  const [forgotPinSuccess, setForgotPinSuccess] = useState('')
  const [confirmLogout, setConfirmLogout] = useState(false)

  const closeChangePassword = () => {
    setChangingPassword(false)
    setPwdPin('')
    setPwdNew('')
    setPwdConfirm('')
    setPwdError('')
    setPwdSuccess('')
  }

  const closeForgotPin = () => {
    setForgotPinOpen(false)
    setPinOtpSent(false)
    setPinOtp('')
    setNewPinValue('')
    setConfirmNewPinValue('')
    setForgotPinError('')
    setForgotPinSuccess('')
  }

  const handleSendPinOtp = async () => {
    if (forgotPinBusy) return
    setForgotPinBusy(true)
    setForgotPinError('')
    setForgotPinSuccess('')
    try {
      const res = await authApi.forgotPin()
      setPinOtpSent(true)
      setForgotPinSuccess(res.message || 'Đã gửi mã OTP 6 ký tự về email của bạn.')
    } catch (err) {
      setForgotPinError(describeError(err))
    } finally {
      setForgotPinBusy(false)
    }
  }

  const handleResetPin = async () => {
    if (forgotPinBusy) return
    const cleanOtp = pinOtp.trim().toUpperCase()
    if (cleanOtp.length !== 6) {
      setForgotPinError('Mã OTP phải gồm đúng 6 ký tự.')
      return
    }
    if (!/^\d{6}$/.test(newPinValue)) {
      setForgotPinError('Mã PIN mới phải gồm đúng 6 chữ số.')
      return
    }
    if (newPinValue !== confirmNewPinValue) {
      setForgotPinError('Xác nhận mã PIN mới không khớp.')
      return
    }
    setForgotPinBusy(true)
    setForgotPinError('')
    setForgotPinSuccess('')
    try {
      const res = await authApi.resetPin({
        otp: cleanOtp,
        newPin: newPinValue,
        confirmNewPin: confirmNewPinValue
      })
      setForgotPinSuccess(res.message || 'Đặt lại mã PIN thành công.')
      setPinOtp('')
      setNewPinValue('')
      setConfirmNewPinValue('')
    } catch (err) {
      setForgotPinError(describeError(err))
    } finally {
      setForgotPinBusy(false)
    }
  }

  const handleChangePassword = async () => {
    if (pwdBusy) return
    if (!/^\d{6}$/.test(pwdPin)) {
      setPwdError('Mã PIN giao dịch phải gồm đúng 6 chữ số.')
      return
    }
    if (pwdNew.length < 6) {
      setPwdError('Mật khẩu mới phải có ít nhất 6 ký tự.')
      return
    }
    if (pwdNew !== pwdConfirm) {
      setPwdError('Mật khẩu xác nhận không trùng khớp.')
      return
    }
    setPwdError('')
    setPwdSuccess('')
    setPwdBusy(true)
    try {
      await authApi.changePassword({
        pin: pwdPin,
        newPassword: pwdNew,
        confirmNewPassword: pwdConfirm,
      })
      setPwdPin('')
      setPwdNew('')
      setPwdConfirm('')
      setPwdSuccess('Đã đổi mật khẩu đăng nhập thành công!')
    } catch (error) {
      setPwdError(describeError(error))
    } finally {
      setPwdBusy(false)
    }
  }
  const ownerChanged = state.ownerKey !== authUserId
  const loading = state.loading || ownerChanged
  const profile = ownerChanged ? null : state.profile
  const kycStatus = ownerChanged ? null : state.kycStatus
  const errorMessage = ownerChanged ? '' : state.errorMessage
  const title = view === 'kyc' ? 'Xác minh danh tính' : 'Tài khoản'
  const allActions = navigation.actions ?? []
  const logoutAction = allActions.find((item) => item.label.toLowerCase().includes('đăng xuất'))
  const kycAction = allActions.find((item) => item.label.includes('KYC'))
  const menuActions = allActions.filter(
    (item) =>
      !item.label.includes('Danh mục') &&
      !item.label.includes('Thử đăng nhập') &&
      !item.label.toLowerCase().includes('đăng xuất')
  )

  if (loading) {
    return (
      <Screen
        header={
          <ScreenHeader title={title} onBack={navigation.onBack} badge={false} />
        }
      >
        <View style={liveStyles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={liveStyles.muted}>Đang tải hồ sơ...</Text>
        </View>
      </Screen>
    )
  }

  if (!profile || !kycStatus) {
    return (
      <Screen
        header={
          <ScreenHeader title={title} onBack={navigation.onBack} badge={false} />
        }
      >
        <View style={liveStyles.centered}>
          <AlertCircle size={36} color={colors.error} />
          <Text style={liveStyles.error}>{errorMessage || 'Không có dữ liệu hồ sơ.'}</Text>
          <Button
            label="Thử lại"
            onPress={() => {
              setState((prev) => ({ ...prev, ownerKey: authUserId, loading: true, errorMessage: '' }))
              void fetchProfile(authUserId)
            }}
          />
        </View>
      </Screen>
    )
  }

  const showProfile = !view || view === 'account'
  const showKyc = !view || view === 'kyc'
  const tierInfo = LIVE_TIER_LIMITS[kycStatus.kycTier] ?? LIVE_TIER_LIMITS[0]
  const displayName = profile.fullName?.trim() || 'Chưa cập nhật họ tên'
  const avatarInitial = (profile.fullName?.trim() || profile.email || 'U').charAt(0).toUpperCase()

  return (
    <Screen
      header={
        <ScreenHeader
          title={title}
          onBack={navigation.onBack}
          badge={false}
        />
      }
    >
      {errorMessage ? (
        <View style={liveStyles.errorBanner}>
          <AlertCircle size={18} color={colors.error} />
          <Text style={liveStyles.errorBannerText}>{errorMessage}</Text>
        </View>
      ) : null}

      {showProfile ? (
        <>
          {/* Stitch 14_profile_v2: Profile Header Card */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Chỉnh sửa hồ sơ cá nhân"
            onPress={() => setEditingProfile(true)}
            style={({ pressed }) => [s.card, local.profile, pressed && s.pressed]}
          >
            <View style={s.avatar}>
              <Text style={s.strong}>{avatarInitial}</Text>
            </View>
            <View style={s.grow}>
              <View style={s.row}>
                <Text style={s.section} numberOfLines={1}>{displayName}</Text>
                <Text style={s.badge}>KYC {tierInfo.label}</Text>
              </View>
              <Text style={s.caption} numberOfLines={1}>{profile.email}</Text>
              <Text style={s.caption} numberOfLines={1}>
                SĐT: {profile.phone?.trim() || 'Chưa cập nhật'}
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </Pressable>

          {/* Stitch 14_profile_v2: Transaction Limits Card */}
          <View style={s.card}>
            <View style={s.row}>
              <Text style={s.section}>Hạn mức giao dịch ({tierInfo.label})</Text>
              <Text style={s.caption}>Quy định máy chủ</Text>
            </View>
            <LimitRow label="Hạn mức theo từng lệnh" value={tierInfo.perTransfer} />
            <LimitRow label="Hạn mức tối đa / ngày" value={tierInfo.daily} />
            <LimitRow label="Hạn mức tối đa / tháng" value={tierInfo.monthly} />
            <View style={s.divider} />
            <View style={s.row}>
              <Text style={s.caption}>Dữ liệu định mức từ máy chủ</Text>
              {kycAction ? (
                <Pressable accessibilityRole="button" onPress={kycAction.onPress}>
                  <Text style={s.badge}>Chi tiết cấp bậc</Text>
                </Pressable>
              ) : (
                <Text style={s.badge}>{LIVE_KYC_BADGES[kycStatus.kycStatus]}</Text>
              )}
            </View>
          </View>

          {/* Stitch 14_profile_v2: Menu Card */}
          {menuActions.length > 0 ? (
            <View style={s.card}>
              {menuActions.map((item) => {
                const isKycItem = item.label.includes('KYC')
                const isPinItem = item.label.includes('PIN')
                const isDeviceItem = item.label.includes('Thiết bị')
                const Icon = isKycItem
                  ? IdCard
                  : isPinItem
                    ? KeyRound
                    : isDeviceItem
                      ? MonitorSmartphone
                      : Bell
                const menuTitle = isKycItem
                  ? 'Xác minh danh tính (KYC)'
                  : isDeviceItem
                    ? 'Thiết bị đã đăng nhập'
                    : isPinItem
                      ? 'Đổi mã PIN'
                      : item.label
                const badgeText = isKycItem
                  ? LIVE_KYC_BADGES[kycStatus.kycStatus]
                  : isPinItem
                    ? '6 chữ số'
                    : undefined

                return (
                  <Pressable
                    key={item.label}
                    accessibilityRole="button"
                    onPress={item.onPress}
                    style={({ pressed }) => [s.menu, pressed && s.pressed]}
                  >
                    <View style={s.row}>
                      <View style={local.menuIcon}>
                        <Icon size={19} color={colors.primary} />
                      </View>
                      <Text style={s.body}>{menuTitle}</Text>
                    </View>
                    <View style={liveStyles.menuRight}>
                      {badgeText ? <Text style={s.badge}>{badgeText}</Text> : null}
                      <ChevronRight size={15} color={colors.textMuted} />
                    </View>
                  </Pressable>
                )
              })}
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setForgotPinError('')
                  setForgotPinSuccess('')
                  setForgotPinOpen(true)
                }}
                style={({ pressed }) => [s.menu, pressed && s.pressed]}
              >
                <View style={s.row}>
                  <View style={local.menuIcon}>
                    <KeyRound size={19} color={colors.primary} />
                  </View>
                  <Text style={s.body}>Quên mã PIN</Text>
                </View>
                <View style={liveStyles.menuRight}>
                  <Text style={s.badge}>OTP Email</Text>
                  <ChevronRight size={15} color={colors.textMuted} />
                </View>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setMyQrOpen(true)}
                style={({ pressed }) => [s.menu, pressed && s.pressed]}
                testID="profile-my-qr-menu"
              >
                <View style={s.row}>
                  <View style={local.menuIcon}>
                    <QrCode size={19} color={colors.primary} />
                  </View>
                  <Text style={s.body}>Mã QR của tôi</Text>
                </View>
                <View style={liveStyles.menuRight}>
                  <Text style={s.badge}>Nhận tiền</Text>
                  <ChevronRight size={15} color={colors.textMuted} />
                </View>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setPwdError('')
                  setPwdSuccess('')
                  setChangingPassword(true)
                }}
                style={({ pressed }) => [s.menu, pressed && s.pressed]}
                testID="profile-change-password-menu"
              >
                <View style={s.row}>
                  <View style={local.menuIcon}>
                    <Lock size={19} color={colors.primary} />
                  </View>
                  <Text style={s.body}>Đổi mật khẩu</Text>
                </View>
                <View style={liveStyles.menuRight}>
                  <Text style={s.badge}>Mã PIN 6 số</Text>
                  <ChevronRight size={15} color={colors.textMuted} />
                </View>
              </Pressable>
            </View>
          ) : null}

          {logoutAction ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setConfirmLogout(true)}
              style={({ pressed }) => [local.logout, pressed && s.pressed]}
            >
              <LogOut size={20} color={colors.error} />
              <Text style={local.logoutText}>Đăng xuất</Text>
            </Pressable>
          ) : null}

          {/* Edit Profile Modal */}
          <Modal
            visible={editingProfile}
            animationType="slide"
            onRequestClose={() => setEditingProfile(false)}
          >
            <Screen
              header={
                <ScreenHeader
                  title="Thông tin cá nhân"
                  onBack={() => setEditingProfile(false)}
                  badge={false}
                />
              }
            >
              <ProfileForm
                key={`${profile.authUserId}:${profile.version}`}
                api={api}
                onSaved={(updated) => setState((prev) => ({ ...prev, profile: updated }))}
                profile={profile}
              />
            </Screen>
          </Modal>

          <MyQrModal
            visible={myQrOpen}
            onClose={() => setMyQrOpen(false)}
            fullName={profile.fullName ?? undefined}
            recipient={profile.phone || profile.email}
          />

          {/* Forgot PIN Modal */}
          <Modal
            visible={forgotPinOpen}
            animationType="slide"
            onRequestClose={() => { if (!forgotPinBusy) closeForgotPin() }}
          >
            <Screen
              header={
                <ScreenHeader
                  title="Quên mã PIN"
                  onBack={() => { if (!forgotPinBusy) closeForgotPin() }}
                  badge={false}
                />
              }
            >
              <View style={s.card}>
                <Text style={s.body}>
                  Nhận mã OTP 6 ký tự qua email tài khoản ({profile.email}) để đặt lại mã PIN giao dịch 6 chữ số mới.
                </Text>
                {forgotPinError ? (
                  <Text accessibilityRole="alert" style={{ color: colors.error, ...typography.label }}>
                    {forgotPinError}
                  </Text>
                ) : null}
                {forgotPinSuccess ? (
                  <Text style={{ color: colors.primary, ...typography.label }}>
                    {forgotPinSuccess}
                  </Text>
                ) : null}
                <Button
                  label={pinOtpSent ? 'Gửi lại mã OTP' : 'Gửi mã OTP về email'}
                  variant={pinOtpSent ? 'secondary' : 'primary'}
                  loading={forgotPinBusy && !pinOtpSent}
                  disabled={forgotPinBusy}
                  onPress={() => void handleSendPinOtp()}
                />
                {pinOtpSent ? (
                  <>
                    <TextField
                      label="Mã OTP (6 ký tự)"
                      autoCapitalize="characters"
                      autoCorrect={false}
                      maxLength={6}
                      placeholder="Nhập mã OTP từ email"
                      value={pinOtp}
                      onChangeText={setPinOtp}
                      editable={!forgotPinBusy}
                    />
                    <TextField
                      label="Mã PIN mới (6 chữ số)"
                      keyboardType="number-pad"
                      password
                      maxLength={6}
                      placeholder="Nhập 6 chữ số PIN mới"
                      value={newPinValue}
                      onChangeText={setNewPinValue}
                      editable={!forgotPinBusy}
                    />
                    <TextField
                      label="Xác nhận mã PIN mới"
                      keyboardType="number-pad"
                      password
                      maxLength={6}
                      placeholder="Nhập lại 6 chữ số PIN mới"
                      value={confirmNewPinValue}
                      onChangeText={setConfirmNewPinValue}
                      editable={!forgotPinBusy}
                    />
                    <Button
                      label="Đặt lại mã PIN"
                      loading={forgotPinBusy}
                      loadingLabel="Đang đặt lại..."
                      disabled={forgotPinBusy}
                      onPress={() => void handleResetPin()}
                    />
                  </>
                ) : null}
              </View>
            </Screen>
          </Modal>

          {/* Change Password by PIN Modal */}
          <Modal
            visible={changingPassword}
            animationType="slide"
            onRequestClose={() => { if (!pwdBusy) closeChangePassword() }}
          >
            <Screen
              header={
                <ScreenHeader
                  title="Đổi mật khẩu"
                  onBack={() => { if (!pwdBusy) closeChangePassword() }}
                  badge={false}
                />
              }
            >
              <View style={s.card}>
                <Text style={s.body}>
                  Xác thực bằng mã PIN giao dịch 6 chữ số để đặt mật khẩu đăng nhập mới.
                </Text>
                {pwdError ? (
                  <Text accessibilityRole="alert" style={{ color: colors.error, ...typography.label }}>
                    {pwdError}
                  </Text>
                ) : null}
                {pwdSuccess ? (
                  <Text style={{ color: colors.primary, ...typography.label }}>
                    {pwdSuccess}
                  </Text>
                ) : null}
                <TextField
                  label="Mã PIN giao dịch (6 chữ số)"
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="Nhập 6 chữ số mã PIN"
                  password
                  value={pwdPin}
                  onChangeText={(val) => setPwdPin(val.replace(/\D/g, '').slice(0, 6))}
                  disabled={pwdBusy}
                  testID="change-password-pin-input"
                />
                <TextField
                  label="Mật khẩu mới"
                  placeholder="Ít nhất 6 ký tự"
                  password
                  value={pwdNew}
                  onChangeText={setPwdNew}
                  disabled={pwdBusy}
                  testID="change-password-new-input"
                />
                <TextField
                  label="Xác nhận mật khẩu mới"
                  placeholder="Nhập lại mật khẩu mới"
                  password
                  value={pwdConfirm}
                  onChangeText={setPwdConfirm}
                  disabled={pwdBusy}
                  testID="change-password-confirm-input"
                />
                <Button
                  label="Lưu mật khẩu mới"
                  loading={pwdBusy}
                  loadingLabel="Đang lưu…"
                  onPress={() => void handleChangePassword()}
                  testID="change-password-submit"
                />
              </View>
            </Screen>
          </Modal>

          {/* Logout Confirmation Modal */}
          {logoutAction ? (
            <Modal
              visible={confirmLogout}
              transparent
              animationType="fade"
              onRequestClose={() => setConfirmLogout(false)}
            >
              <View style={local.overlay}>
                <View style={s.card}>
                  <Text style={s.section}>Đăng xuất tài khoản</Text>
                  <Text style={s.body}>
                    Bạn có chắc chắn muốn đăng xuất? Bạn sẽ cần đăng nhập lại để tiếp tục sử dụng.
                  </Text>
                  <Button
                    label="Đăng xuất"
                    onPress={() => {
                      setConfirmLogout(false)
                      logoutAction.onPress()
                    }}
                  />
                  <Button
                    label="Hủy"
                    variant="secondary"
                    onPress={() => setConfirmLogout(false)}
                  />
                </View>
              </View>
            </Modal>
          ) : null}
        </>
      ) : null}

      {showKyc ? (
        <KycSection
          key={profile.authUserId}
          api={api}
          kycStatus={kycStatus}
          onReload={() => fetchProfile(authUserId)}
          onSubmitted={(updated) => setState((prev) => ({ ...prev, profile: updated }))}
          picker={picker}
          profile={profile}
        />
      ) : null}

      <Text style={liveStyles.disclaimer}>
        FinVault · Ví điện tử
      </Text>
    </Screen>
  )
}

type ProfileModel = ReturnType<typeof useProfilePreview>

function PreviewProfileScreen({ view, ...navigation }: { view: ProfileView } & ScaffoldNavigation) {
  const model = useProfilePreview(view)
  return (
    <PreviewLayout
      model={model}
      navigation={navigation}
      title={view === 'account' ? 'Tài khoản' : 'Xác minh danh tính'}
      operation={view === 'kyc'}
      actionLabel="Gửi hồ sơ"
      scenarios={[
        { field: 'kycState', label: 'KYC', options: model.ui.kyc },
        { field: 'accountTier', label: 'Cấp tài khoản', options: model.ui.tierCards.map((tier) => ({ value: tier.value, label: tier.label })) },
      ]}
    >
      {view === 'account' ? <AccountFrame model={model} actions={navigation.actions} /> : <KycFrame model={model} />}
    </PreviewLayout>
  )
}

function AccountFrame({ model, actions }: { model: ProfileModel; actions: ScaffoldNavigation['actions'] }) {
  const [editing, setEditing] = useState(false)
  const [logout, setLogout] = useState(false)
  const tier = model.ui.tierCards.find((item) => item.value === model.draft.accountTier) ?? model.ui.tierCards[2]
  const menu = actions?.filter((item) => !item.label.includes('Danh mục') && !item.label.includes('Thử đăng nhập')) ?? []
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Chỉnh sửa hồ sơ" onPress={() => setEditing(true)} style={[s.card, local.profile]}>
        <View style={s.avatar}><Text style={s.strong}>A</Text></View>
        <View style={s.grow}>
          <View style={s.row}><Text style={s.section}>{model.ui.name.replace(' (mẫu)', '')}</Text><Text style={s.badge}>KYC {tier.label}</Text></View>
          <Text style={s.caption}>{model.ui.email}</Text>
          <Text style={s.caption}>SĐT: {model.ui.maskedPhone}</Text>
        </View>
        <ChevronRight size={18} color={colors.textMuted} />
      </Pressable>
      <PreviewCard title={`Hạn mức giao dịch (${tier.label})`}>
        <LimitRow label="Hạn mức theo từng lệnh" value={tier.perTransfer} />
        <LimitRow label="Hạn mức tối đa / ngày" value={tier.daily} />
        <LimitRow label="Hạn mức tối đa / tháng" value={tier.monthly} />
        <View style={s.row}><Text style={s.caption}>Dữ liệu định mức tài khoản mẫu</Text><Text style={s.badge}>Chi tiết cấp bậc</Text></View>
      </PreviewCard>
      <PreviewCard>
        {menu.map((item) => {
          const Icon = item.label.includes('KYC')
            ? IdCard
            : item.label.includes('PIN')
              ? KeyRound
              : item.label.includes('Thiết bị')
                ? MonitorSmartphone
                : Bell
          return (
            <Pressable key={item.label} accessibilityRole="button" onPress={item.onPress} style={s.menu}>
              <View style={s.row}>
                <View style={local.menuIcon}><Icon size={19} color={colors.primary} /></View>
                <Text style={s.body}>
                  {item.label.includes('KYC')
                    ? 'Xác minh danh tính (KYC)'
                    : item.label.includes('Thiết bị')
                      ? 'Thiết bị đã đăng nhập'
                      : item.label.includes('PIN')
                        ? 'Đổi mã PIN 6 chữ số'
                        : item.label}
                </Text>
              </View>
              <ChevronRight size={15} color={colors.textMuted} />
            </Pressable>
          )
        })}
      </PreviewCard>
      <Pressable accessibilityRole="button" onPress={() => setLogout(true)} style={local.logout}>
        <LogOut size={20} color={colors.error} />
        <Text style={local.logoutText}>Đăng xuất</Text>
      </Pressable>
      <Modal visible={editing} animationType="slide" onRequestClose={() => setEditing(false)}>
        <Screen header={<ScreenHeader title="Thông tin cá nhân" onBack={() => setEditing(false)} />} footer={<View style={local.footer}><Button label="Lưu hồ sơ" disabled /></View>}>
          <PreviewCard><PreviewFields model={model} initialValues={model.ui.initial} /></PreviewCard>
        </Screen>
      </Modal>
      <Modal visible={logout} transparent animationType="fade" onRequestClose={() => setLogout(false)}>
        <View style={local.overlay}>
          <View style={s.card}>
            <Text style={s.section}>Đăng xuất tài khoản</Text>
            <Text style={s.body}>Bạn có chắc chắn muốn rời bản mẫu để mở màn đăng nhập?</Text>
            <Button label="Đăng xuất" onPress={() => { setLogout(false); actions?.find((item) => item.label.includes('Thử đăng nhập'))?.onPress() }} />
            <Button label="Hủy" variant="secondary" onPress={() => setLogout(false)} />
          </View>
        </View>
      </Modal>
    </>
  )
}

function LimitRow({ label, value }: { label: string; value: string }) {
  return <View style={s.row}><Text style={s.caption}>{label}</Text><Text style={s.body}>{value}</Text></View>
}

function KycFrame({ model }: { model: ProfileModel }) {
  const state = model.draft.kycState ?? 'draft'
  const ready = state === 'ready'
  const showForm = ['draft', 'ready', 'file-error', 'permission', 'rejected'].includes(state)
  return (
    <>
      <PreviewCard title="Lộ trình nâng cấp tài khoản">
        <View style={local.roadmap}>
          {model.ui.tierCards.map((tier, index) => (
            <View key={tier.value} style={local.step}>
              <View style={[local.stepCircle, index === 0 && local.currentStep]}>
                <Text style={index === 0 ? local.white : s.muted}>{index}</Text>
              </View>
              <Text style={s.caption}>{tier.label}</Text>
              <Text style={s.caption}>{index === 0 ? 'Hiện tại' : index === 1 ? 'CCCD 2 mặt' : 'Quản trị duyệt'}</Text>
            </View>
          ))}
        </View>
      </PreviewCard>
      <View style={s.row}><Text style={s.section}>Hạn mức giao dịch theo cấp</Text><Text style={s.caption}>Dữ liệu hệ thống mẫu</Text></View>
      {model.ui.tierCards.map((tier, index) => (
        <View key={tier.value} style={[s.card, index === 0 && local.activeTier]}>
          <View style={s.row}>
            <View style={s.row}><ShieldCheck size={18} color={colors.primary} /><Text style={s.section}>Tài khoản {tier.label}</Text></View>
            <Text style={s.badge}>{index === 0 ? 'Cấp hiện tại' : index === 1 ? 'Mục tiêu' : 'Nâng cao'}</Text>
          </View>
          <Text style={s.caption}>{tier.description}</Text>
          <View style={local.limits}>
            <LimitTile label="Mỗi lần" value={tier.perTransfer} />
            <LimitTile label="Mỗi ngày" value={tier.daily} />
            <LimitTile label="Mỗi tháng" value={tier.monthly} />
          </View>
        </View>
      ))}
      <PreviewScenario model={model} variants={model.ui.kyc} field="kycState" />
      {showForm ? (
        <PreviewCard title="Nộp hồ sơ CCCD để lên Cấp 1">
          <PreviewFields model={model} />
          {model.ui.uploadSides.map((side) => (
            <View key={side.value} style={s.compact}>
              <Text style={s.section}>{side.label} CCCD *</Text>
              <View style={s.upload}>
                <FileImage size={30} color={colors.textMuted} />
                <Text style={s.caption}>{ready ? 'Ảnh mẫu đã sẵn sàng' : 'Tải ảnh căn cước (JPEG/PNG ≤5 MiB)'}</Text>
                <View style={s.row}>
                  <Camera size={16} color={colors.primary} />
                  <Text style={s.strong}>Chụp ảnh</Text>
                  <FileImage size={16} color={colors.primary} />
                  <Text style={s.strong}>Thư viện</Text>
                </View>
              </View>
            </View>
          ))}
          <Text style={s.caption}>Định dạng JPEG hoặc PNG, tối đa 5 MiB mỗi ảnh. Chụp rõ bốn góc, không lóa và không che khuất thông tin.</Text>
        </PreviewCard>
      ) : null}
    </>
  )
}

function LimitTile({ label, value }: { label: string; value: string }) {
  return <View style={local.limitTile}><Text style={s.caption}>{label}</Text><Text style={local.limitValue}>{value}</Text></View>
}

const liveStyles = StyleSheet.create({
  centered: {
    alignItems: 'center',
    flex: 1,
    gap: spacing.md,
    justifyContent: 'center',
    padding: spacing.xl
  },
  muted: {
    ...typography.body,
    color: colors.textMuted
  },
  error: {
    ...typography.body,
    color: colors.error,
    textAlign: 'center'
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.errorBackground,
    borderRadius: radii.control,
    padding: spacing.md
  },
  errorBannerText: {
    ...typography.label,
    color: colors.error,
    flex: 1
  },
  menuRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm
  },
  disclaimer: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: spacing.sm
  }
})

const local = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  menuIcon: { width: 30, height: 30, borderRadius: 8, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  logout: { minHeight: 54, borderRadius: 16, backgroundColor: colors.errorBackground, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  logoutText: { ...typography.button, color: colors.error },
  footer: { padding: 16 },
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: 24 },
  roadmap: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 8 },
  step: { alignItems: 'center', gap: 5 },
  stepCircle: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.disabled, alignItems: 'center', justifyContent: 'center' },
  currentStep: { backgroundColor: colors.primary },
  white: { ...typography.label, color: colors.primaryForeground },
  activeTier: { borderColor: colors.primary },
  limits: { flexDirection: 'row', gap: 5 },
  limitTile: { flex: 1, borderRadius: 8, backgroundColor: colors.background, padding: 7, gap: 4 },
  limitValue: { ...typography.caption, fontSize: 10, color: colors.text, fontFamily: 'BeVietnamPro-SemiBold' },
})
