import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { NavigationContainer, DefaultTheme } from '@react-navigation/native'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { ArrowDownCircle, FileCheck2, LayoutDashboard, ShieldCheck, Store, Ticket, UserRound } from 'lucide-react-native'
import { StyleSheet, Text, View } from 'react-native'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { AdminScreen } from '../features/admin'
import { colors, spacing, typography } from '../theme/tokens'

type AdminTabParams = {
  Dashboard: undefined
  Kyc: undefined
  Merchants: undefined
  Topups: undefined
  Vouchers: undefined
  Reconciliation: undefined
  Account: undefined
}

export type AdminAccountProps = {
  userId: string
  firstName?: string
  signingOut: boolean
  onSignOut: () => void
}

const AdminTabs = createBottomTabNavigator<AdminTabParams>()

const adminTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
  },
}

function AdminDashboardTab() {
  return <AdminScreen view="dashboard" hideTabSwitcher />
}

function AdminKycTab() {
  return <AdminScreen view="kyc" hideTabSwitcher />
}

function AdminMerchantsTab() {
  return <AdminScreen view="merchants" hideTabSwitcher />
}

function AdminTopupsTab() {
  return <AdminScreen view="topups" hideTabSwitcher />
}

function AdminVouchersTab() {
  return <AdminScreen view="vouchers" hideTabSwitcher />
}

function AdminReconciliationTab() {
  return <AdminScreen view="reconciliation" hideTabSwitcher />
}

function AdminAccountTab({ account }: { account: AdminAccountProps }) {
  return (
    <Screen header={<ScreenHeader title="Tài khoản Admin" badge={false} />}>
      <View style={styles.card}>
        <Text style={styles.title}>{account.firstName || 'Quản trị viên'}</Text>
        <Text style={styles.muted}>Vai trò: ADMIN</Text>
        <Text style={styles.muted}>ID: {account.userId}</Text>
      </View>
      <Button
        label="Đăng xuất"
        variant="secondary"
        loading={account.signingOut}
        loadingLabel="Đang đăng xuất…"
        onPress={account.onSignOut}
      />
    </Screen>
  )
}

export function AdminNavigator(account: AdminAccountProps) {
  const insets = useSafeAreaInsets()
  return (
    <NavigationContainer theme={adminTheme}>
      <AdminTabs.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            paddingBottom: Math.max(insets.bottom, 6),
            height: 58 + Math.max(insets.bottom, 6),
          },
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '600',
          },
          tabBarIcon: ({ color, size }) => {
            switch (route.name) {
              case 'Dashboard':
                return <LayoutDashboard color={color} size={size} />
              case 'Kyc':
                return <ShieldCheck color={color} size={size} />
              case 'Merchants':
                return <Store color={color} size={size} />
              case 'Topups':
                return <ArrowDownCircle color={color} size={size} />
              case 'Vouchers':
                return <Ticket color={color} size={size} />
              case 'Reconciliation':
                return <FileCheck2 color={color} size={size} />
              case 'Account':
                return <UserRound color={color} size={size} />
            }
          },
        })}
      >
        <AdminTabs.Screen name="Dashboard" component={AdminDashboardTab} options={{ title: 'Tổng quan' }} />
        <AdminTabs.Screen name="Kyc" component={AdminKycTab} options={{ title: 'KYC' }} />
        <AdminTabs.Screen name="Merchants" component={AdminMerchantsTab} options={{ title: 'Merchant' }} />
        <AdminTabs.Screen name="Topups" component={AdminTopupsTab} options={{ title: 'Nạp tiền' }} />
        <AdminTabs.Screen name="Vouchers" component={AdminVouchersTab} options={{ title: 'Voucher' }} />
        <AdminTabs.Screen name="Reconciliation" component={AdminReconciliationTab} options={{ title: 'Đối soát' }} />
        <AdminTabs.Screen name="Account" options={{ title: 'Tài khoản' }}>
          {() => <AdminAccountTab account={account} />}
        </AdminTabs.Screen>
      </AdminTabs.Navigator>
    </NavigationContainer>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  title: { ...typography.sectionTitle, color: colors.text },
  muted: { ...typography.caption, color: colors.textMuted },
})
