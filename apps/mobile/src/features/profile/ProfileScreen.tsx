import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { ApiError } from '@finvault/api-client'
import { KycSection } from './KycSection'
import { ProfileForm } from './ProfileForm'
import type { KycMediaPickerPort, ProfileApiPort, UserKycStatus, UserProfile } from './types'

interface ProfileScreenProps {
  api: ProfileApiPort
  picker?: KycMediaPickerPort
  authUserId?: string
}

export function ProfileScreen({ api, picker, authUserId }: ProfileScreenProps) {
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

  const ownerChanged = state.ownerKey !== authUserId
  const loading = state.loading || ownerChanged
  const profile = ownerChanged ? null : state.profile
  const kycStatus = ownerChanged ? null : state.kycStatus
  const errorMessage = ownerChanged ? '' : state.errorMessage

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Đang tải hồ sơ...</Text>
      </View>
    )
  }

  if (!profile || !kycStatus) {
    return (
      <View style={styles.centered}>
        <Text style={styles.error}>{errorMessage || 'Không có dữ liệu hồ sơ.'}</Text>
        <TouchableOpacity
          onPress={() => {
            setState((prev) => ({ ...prev, ownerKey: authUserId, loading: true, errorMessage: '' }))
            void fetchProfile(authUserId)
          }}
          style={styles.retryBtn}
        >
          <Text style={styles.retryText}>Thử lại</Text>
        </TouchableOpacity>
      </View>
    )
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {errorMessage ? <Text style={styles.error}>{errorMessage}</Text> : null}
      <ProfileForm
        key={`${profile.authUserId}:${profile.version}`}
        api={api}
        onSaved={(updated) => setState((prev) => ({ ...prev, profile: updated }))}
        profile={profile}
      />
      <KycSection
        key={profile.authUserId}
        api={api}
        kycStatus={kycStatus}
        onReload={() => fetchProfile(authUserId)}
        onSubmitted={(updated) => setState((prev) => ({ ...prev, profile: updated }))}
        picker={picker}
        profile={profile}
      />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
    padding: 16
  },
  centered: {
    alignItems: 'center',
    flex: 1,
    gap: 12,
    justifyContent: 'center',
    padding: 24
  },
  muted: {
    color: '#64748b',
    fontSize: 14
  },
  error: {
    color: '#b42318',
    fontSize: 14,
    textAlign: 'center'
  },
  retryBtn: {
    backgroundColor: '#1456c0',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10
  },
  retryText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600'
  }
})
