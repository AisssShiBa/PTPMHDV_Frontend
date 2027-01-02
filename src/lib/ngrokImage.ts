const NGROK_HOST_PATTERN = /\.ngrok(?:-free)?\.(?:dev|app|io)$/i

export function isNgrokUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl)
    return NGROK_HOST_PATTERN.test(parsed.hostname)
  } catch {
    return false
  }
}

export interface ResolvedImageSource {
  src: string
  revoke?: () => void
}

/**
 * Resolves a presigned image URL for <img> rendering.
 * For ngrok free-tier domains, fetches the image with the `ngrok-skip-browser-warning`
 * header and returns a revocable Blob URL so the browser does not receive ngrok's HTML
 * interstitial page (ERR_NGROK_6024) on direct <img> requests.
 */
export async function resolveImageSource(
  rawUrl: string,
  signal?: AbortSignal
): Promise<ResolvedImageSource> {
  const parsed = new URL(rawUrl)
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Invalid image URL protocol')
  }
  if (!NGROK_HOST_PATTERN.test(parsed.hostname)) {
    return { src: rawUrl }
  }
  const response = await fetch(rawUrl, {
    headers: { 'ngrok-skip-browser-warning': 'true' },
    referrerPolicy: 'no-referrer',
    signal,
  })
  const contentType = response.headers.get('content-type') ?? ''
  if (!response.ok || !contentType.toLowerCase().startsWith('image/')) {
    throw new Error('Failed to load image from ngrok tunnel')
  }
  const blob = await response.blob()
  const objectUrl = URL.createObjectURL(blob)
  return {
    src: objectUrl,
    revoke: () => URL.revokeObjectURL(objectUrl),
  }
}
