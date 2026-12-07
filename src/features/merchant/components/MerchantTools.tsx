import { OutletList } from './OutletList'
import { ApiKeyManager } from './ApiKeyManager'
import { MerchantWalletCard } from './MerchantWalletCard'
import type { MerchantRecord } from '../types/merchant.types'
export function MerchantTools({
  owner,
  merchant,
}: {
  owner: string
  merchant: MerchantRecord
}) {
  return (
    <div className="space-y-6">
      {merchant.status === 'APPROVED' && (
        <>
          <MerchantWalletCard
            owner={owner}
            merchantId={merchant.id}
            businessName={merchant.businessName}
          />
          <OutletList
            owner={owner}
            merchantId={merchant.id}
            businessName={merchant.businessName}
          />
        </>
      )}
      <ApiKeyManager
        merchantId={merchant.id}
        approved={merchant.status === 'APPROVED'}
      />
    </div>
  )
}
