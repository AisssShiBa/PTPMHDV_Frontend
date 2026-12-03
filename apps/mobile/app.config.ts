import type { ConfigContext, ExpoConfig } from 'expo/config'

const cameraPermission = 'FinVault cần camera để quét mã QR và chụp ảnh xác minh danh tính.'

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: config.name ?? 'FinVault Mobile',
  slug: config.slug ?? 'finvault-mobile',
  plugins: [
    ...(config.plugins ?? []),
    'expo-secure-store',
    [
      'expo-camera',
      {
        cameraPermission,
        microphonePermission: false,
        recordAudioAndroid: false,
      },
    ],
    [
      'expo-image-picker',
      {
        cameraPermission,
        photosPermission: 'FinVault cần thư viện ảnh để chọn ảnh xác minh danh tính.',
        microphonePermission: false,
      },
    ],
    [
      'expo-build-properties',
      {
        android: {
          usesCleartextTraffic: process.env.NODE_ENV !== 'production'
        }
      }
    ]
  ]
})
