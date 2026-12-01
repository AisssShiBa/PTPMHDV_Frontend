import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context'
import { useFonts } from 'expo-font'
import { ActivityIndicator, Text, View } from 'react-native'
import { AppRoot } from './src/app/AppRoot'
import regular from './assets/fonts/BeVietnamPro-Regular.ttf'
import medium from './assets/fonts/BeVietnamPro-Medium.ttf'
import semibold from './assets/fonts/BeVietnamPro-SemiBold.ttf'
import bold from './assets/fonts/BeVietnamPro-Bold.ttf'

export default function App() {
  const [loaded, error] = useFonts({
    BeVietnamPro: regular,
    'BeVietnamPro-Medium': medium,
    'BeVietnamPro-SemiBold': semibold,
    'BeVietnamPro-Bold': bold,
  })
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      {loaded ? <AppRoot /> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{error ? <Text>Không thể tải phông chữ. Vui lòng mở lại ứng dụng.</Text> : <ActivityIndicator />}</View>}
    </SafeAreaProvider>
  )
}
