import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useObjectUrl } from './useObjectUrl'

// specs/scenario-preparation/ux.md section 56 (Data): the preview and the Handout page use an object URL that is revoked.

describe('useObjectUrl', () => {
  const createObjectURL = vi.fn<(blob: Blob) => string>()
  const revokeObjectURL = vi.fn<(url: string) => void>()

  beforeEach(() => {
    let count = 0
    createObjectURL.mockImplementation(() => `blob:test/${++count}`)
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    createObjectURL.mockReset()
    revokeObjectURL.mockReset()
  })

  it('is null without a blob and creates no URL', () => {
    const { result } = renderHook(() => useObjectUrl(null))

    expect(result.current).toBeNull()
    expect(createObjectURL).not.toHaveBeenCalled()
  })

  // Tests render in StrictMode, so mounting runs the effect twice: create, revoke, create.
  function createdUrls(): string[] {
    return createObjectURL.mock.results.map((call) => call.value as string)
  }

  it('creates a URL for the blob and revokes any extra one a remount made', () => {
    const blob = new Blob(['png'])

    const { result } = renderHook(() => useObjectUrl(blob))

    const urls = createdUrls()
    expect(createObjectURL).toHaveBeenCalledWith(blob)
    expect(result.current).toBe(urls.at(-1))
    urls.slice(0, -1).forEach((url) => expect(revokeObjectURL).toHaveBeenCalledWith(url))
    expect(revokeObjectURL).not.toHaveBeenCalledWith(result.current)
  })

  it('revokes the URL on unmount', () => {
    const blob = new Blob(['png'])
    const { unmount } = renderHook(() => useObjectUrl(blob))

    const liveUrl = createdUrls().at(-1)

    unmount()

    expect(revokeObjectURL).toHaveBeenCalledWith(liveUrl)
  })

  it('revokes the old URL and creates a new one when the blob changes, and creates none for the same blob again', () => {
    const first = new Blob(['one'])
    const second = new Blob(['two'])
    const { result, rerender } = renderHook(({ blob }) => useObjectUrl(blob), { initialProps: { blob: first as Blob | null } })

    const firstUrl = result.current
    const createdOnMount = createObjectURL.mock.calls.length

    rerender({ blob: first })
    expect(createObjectURL).toHaveBeenCalledTimes(createdOnMount)

    rerender({ blob: second })
    expect(revokeObjectURL).toHaveBeenCalledWith(firstUrl)
    expect(createObjectURL).toHaveBeenLastCalledWith(second)
    const secondUrl = result.current
    expect(secondUrl).toBe(createdUrls().at(-1))
    expect(secondUrl).not.toBe(firstUrl)

    rerender({ blob: null })
    expect(revokeObjectURL).toHaveBeenCalledWith(secondUrl)
    expect(result.current).toBeNull()
  })
})
