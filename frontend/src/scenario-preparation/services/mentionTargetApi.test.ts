import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getMentionTargets, mentionTargetQueryKeys } from './mentionTargetApi'

// specs/mentions/spec.md (Suggestions): GET /api/campaigns/{campaignId}/mention-targets.
function jsonResponse(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const targets = {
  investigators: [{ id: 'harvey', name: 'Harvey Walters' }],
  nonPlayerEntities: [{ id: 'n1', type: 'HumanNpc', name: 'Mr. Knott' }],
  items: [{ id: 'k1', name: "Walter Corbitt's diary", holder: null }],
  handouts: [
    {
      id: 'h1',
      title: 'The front door',
      kind: 'ReadAloud',
      visibility: 'PlayerFacing',
      owner: { type: 'Scene', id: 's1', title: 'The Corbitt House', scenarioTitle: 'The Haunting' },
    },
  ],
}

describe('mention targets API', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => vi.stubGlobal('fetch', fetchMock))

  afterEach(() => {
    vi.unstubAllGlobals()
    fetchMock.mockReset()
  })

  it('keys the query under the Campaign', () => {
    expect(mentionTargetQueryKeys.list('c1')).toEqual(['campaigns', 'c1', 'mention-targets', 'list'])
  })

  it('returns the targets in the order the server sends them', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, targets))

    expect(await getMentionTargets('token', 'c1')).toEqual(targets)
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/campaigns/c1/mention-targets',
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer token' }) }),
    )
  })

  it('resolves to null when the API answers 404', async () => {
    fetchMock.mockResolvedValue(jsonResponse(404))

    await expect(getMentionTargets('token', 'c1')).resolves.toBeNull()
  })

  it('rejects a target with a field beyond the contract', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ...targets, investigators: [{ id: 'harvey', name: 'Harvey Walters', position: 1 }] }))

    await expect(getMentionTargets('token', 'c1')).rejects.toThrow()
  })
})
