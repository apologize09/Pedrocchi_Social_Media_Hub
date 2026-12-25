import { afterEach, describe, expect, it, vi } from 'vitest'

import { createHttpRepositories } from '@/infrastructure/repositories/createHttpRepositories'

function jsonResponse(data: unknown) {
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ({ ok: true, data }),
  }
}

function headerValue(headers: HeadersInit | undefined, name: string): string | null {
  if (!headers) return null
  return new Headers(headers).get(name)
}

describe('HTTP repositories body-less posts', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('soft-deletes a creator without sending an empty JSON body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ id: 'creator-1' }))
    vi.stubGlobal('fetch', fetchMock)

    await createHttpRepositories().creators.softDelete('creator-1')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/creators/creator-1/soft-delete')
    expect(init.method).toBe('POST')
    expect(init.body).toBeUndefined()
    expect(headerValue(init.headers, 'content-type')).toBeNull()
  })

  it('duplicates a post without sending an empty JSON body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        id: 'post-2',
        title: 'Copy',
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await createHttpRepositories().posts.duplicate('post-1')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/posts/post-1/duplicate')
    expect(init.method).toBe('POST')
    expect(init.body).toBeUndefined()
    expect(headerValue(init.headers, 'content-type')).toBeNull()
  })

  it('keeps JSON content-type when a request has a body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ id: 'creator-1' }))
    vi.stubGlobal('fetch', fetchMock)

    await createHttpRepositories().creators.upsert({
      id: 'creator-1',
      workspaceId: 'ws-1',
      brandId: 'brand-1',
      name: 'Temp Creator',
      createdAt: '2026-12-25T00:00:00.000Z',
      updatedAt: '2026-12-25T00:00:00.000Z',
    })

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(init.method).toBe('PUT')
    expect(init.body).toBeTypeOf('string')
    expect(headerValue(init.headers, 'content-type')).toBe('application/json')
  })
})
