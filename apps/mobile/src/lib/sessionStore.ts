import type { SessionData, TokenStore } from '@finvault/api-client'

type SecureStorage = {
  getItemAsync(key: string): Promise<string | null>
  setItemAsync(key: string, value: string): Promise<void>
  deleteItemAsync(key: string): Promise<void>
}

export class SessionStorageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SessionStorageError'
  }
}

export function createMobileSessionStore(storage: SecureStorage) {
  const refreshTokenKey = 'finvault.refreshToken'
  let accessToken: string | null = null
  let refreshToken: string | null = null
  let userId: string | null = null
  let persistence: Promise<void> = Promise.resolve()
  let storageError: SessionStorageError | null = null
  let revision = 0

  const enqueue = (operation: () => Promise<void>, failureMessage: string) => {
    const operationRevision = ++revision
    storageError = null
    // Serialize writes so an earlier save cannot finish after logout deletes it.
    persistence = persistence.then(operation).catch(() => {
      if (revision === operationRevision) storageError = new SessionStorageError(failureMessage)
    })
  }

  const tokenStore: TokenStore = {
    getAccessToken: () => accessToken,
    getRefreshToken: () => refreshToken,
    getUserId: () => userId,
    setSession: (session: SessionData) => {
      accessToken = session.accessToken
      refreshToken = session.refreshToken ?? null
      userId = session.user.id
      const nextRefreshToken = refreshToken
      enqueue(
        () => nextRefreshToken
          ? storage.setItemAsync(refreshTokenKey, nextRefreshToken)
          : storage.deleteItemAsync(refreshTokenKey),
        'Không thể lưu phiên đăng nhập an toàn.',
      )
    },
    clear: () => {
      accessToken = null
      refreshToken = null
      userId = null
      enqueue(
        () => storage.deleteItemAsync(refreshTokenKey),
        'Không thể xóa phiên đăng nhập an toàn.',
      )
    },
  }

  return {
    ...tokenStore,
    async waitForPersistence(): Promise<void> {
      let current: Promise<void>
      do {
        current = persistence
        await current
      } while (current !== persistence)
      if (storageError) throw storageError
    },
    async restoreRefreshToken(): Promise<string | null> {
      const readRevision = revision
      const stored = await storage.getItemAsync(refreshTokenKey)
      if (readRevision !== revision) return null
      refreshToken = stored
      return stored
    },
  }
}
