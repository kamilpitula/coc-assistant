import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FINISH_NOTES_WAIT_MS, settleWithin } from './finishNotesWait'

// specs/scene-play/ux.md section 25.2: the finish waits at most 5 seconds for the pending notes, whatever the outcome.
describe('settleWithin', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('waits at most five seconds for the notes', () => {
    expect(FINISH_NOTES_WAIT_MS).toBe(5000)
  })

  it('resolves the promise value when it settles in time', async () => {
    await expect(settleWithin(Promise.resolve(true), FINISH_NOTES_WAIT_MS)).resolves.toBe(true)
    await expect(settleWithin(Promise.resolve(false), FINISH_NOTES_WAIT_MS)).resolves.toBe(false)
  })

  it('resolves false when the promise hangs past the wait', async () => {
    const hanging = settleWithin(new Promise<boolean>(() => undefined), FINISH_NOTES_WAIT_MS)
    const assertion = expect(hanging).resolves.toBe(false)
    await vi.advanceTimersByTimeAsync(FINISH_NOTES_WAIT_MS)
    await assertion
  })

  it('resolves false on rejection', async () => {
    await expect(settleWithin(Promise.reject(new Error('The network is down')), FINISH_NOTES_WAIT_MS)).resolves.toBe(false)
  })
})
