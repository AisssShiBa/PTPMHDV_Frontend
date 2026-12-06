export function tryCreateSecureUuid(): string | undefined {
  const expoRuntime = (globalThis as { expo?: { uuidv4?: () => string } }).expo
  if (typeof expoRuntime?.uuidv4 === 'function') return expoRuntime.uuidv4()
  return globalThis.crypto?.randomUUID?.()
}
