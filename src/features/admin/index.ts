// Feature: admin — the only public entry point for this feature.
export { AdminDashboard } from './components/AdminDashboard'
export { AdminKycManager } from './components/AdminKycManager'
export { AdminMerchantManager } from './components/AdminMerchantManager'
export { AdminTopupManager } from './components/AdminTopupManager'
export { AdminKycDocumentsViewer } from './components/AdminKycDocumentsViewer'
export { AdminReconciliation } from './reconciliation/components/AdminReconciliation'
export { reconciliationApi } from './reconciliation/api'
export {
  reconciliationKeys,
  useReconciliationReports,
  useReconciliationReport,
  useRunReconciliation,
  useAdjustAnomaly
} from './reconciliation/queries'
export type {
  AdjustAnomalyPayload,
  AdjustAnomalyResult,
  AdjustmentDirection,
  ReconciliationAnomaly,
  ReconciliationReport,
  ReconciliationReportPage,
  ReconciliationRunMode
} from './reconciliation/types'
export { adjustAnomalySchema, adjustAmountSchema } from './reconciliation/schemas'
export { adminApi } from './api/admin.api'
export {
  adminKeys,
  useAdminDashboard,
  useAdminKycList,
  useKycDocuments,
  useReviewKyc,
  useChangeKycTier,
  useAdminMerchantList,
  useReviewMerchant,
  useAdminTopups,
  useApproveTopup,
  useRejectTopup
} from './api/admin.queries'
export type {
  AdminAuditActivity,
  AdminDashboardStats,
  AdminKycDocuments,
  AdminKycItem,
  AdminKycListParams,
  AdminKycPage,
  AdminMerchantItem,
  AdminMerchantListParams,
  AdminMerchantPage,
  AdminMerchantStatus,
  AdminTopup,
  AdminTopupStatus
} from './types/admin.types'
export { kycReviewSchema, kycTierSchema, merchantReviewSchema, topupRejectSchema } from './schemas/admin.schema'
