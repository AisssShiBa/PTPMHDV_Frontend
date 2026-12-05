const KYC_WALLET_RECHECK_MS = 4000

export function createKycWalletRefresh(
  ownerId: string,
  isActiveOwner: () => boolean,
  refreshWallet: () => void,
) {
  let retry: ReturnType<typeof setTimeout> | undefined

  return {
    onNotification(notification: { userId: string; type: string }) {
      if (notification.userId !== ownerId || !isActiveOwner()) return
      if (!['KYC_APPROVED', 'KYC_REJECTED', 'KYC_TIER_CHANGED'].includes(notification.type)) return

      // Notification and Wallet consume KYC events independently.
      const shouldRefreshNow = retry === undefined
      clearTimeout(retry)
      retry = setTimeout(() => {
        retry = undefined
        if (isActiveOwner()) refreshWallet()
      }, KYC_WALLET_RECHECK_MS)
      if (shouldRefreshNow) refreshWallet()
    },
    dispose() {
      clearTimeout(retry)
      retry = undefined
    },
  }
}
