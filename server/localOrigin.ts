const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]'])

export function isAllowedLocalOrigin(origin: string | undefined): boolean {
  if (!origin) return true
  try {
    const url = new URL(origin)
    return (url.protocol === 'http:' || url.protocol === 'https:') && LOCAL_HOSTS.has(url.hostname)
  } catch {
    return false
  }
}
