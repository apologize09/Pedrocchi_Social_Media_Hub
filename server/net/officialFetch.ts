const OFFICIAL_API_HOSTS = new Set([
  'oauth2.googleapis.com',
  'www.googleapis.com',
  'youtubeanalytics.googleapis.com',
  'graph.facebook.com',
  'open.tiktokapis.com',
])

export class OfficialFetchError extends Error {
  constructor(message: string) {
    super(message)
  }
}

export function assertOfficialApiUrl(rawUrl: string): URL {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    throw new OfficialFetchError('Official API URL is invalid')
  }
  if (url.protocol !== 'https:') {
    throw new OfficialFetchError('Official API requests must use https')
  }
  if (url.username || url.password) {
    throw new OfficialFetchError('Official API URL must not include credentials')
  }
  if (!OFFICIAL_API_HOSTS.has(url.hostname)) {
    throw new OfficialFetchError('Official API host is not allow-listed')
  }
  return url
}

export async function officialFetch(rawUrl: string, init?: RequestInit): Promise<Response> {
  const url = assertOfficialApiUrl(rawUrl)
  return fetch(url, init)
}
