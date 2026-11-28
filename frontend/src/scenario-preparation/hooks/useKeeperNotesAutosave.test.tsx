import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { KeeperNotesConflictError, SceneNotFoundError, SceneValidationError } from '@/scenario-preparation/services/sceneApi'
import type { RichTextDocument } from '@/shared/types/RichText'

import { useKeeperNotesAutosave } from './useKeeperNotesAutosave'

// specs/scenario-preparation/ux.md section 73.2 and 73.3: the autosave behavior behind the Keeper notes section.

const api = vi.hoisted(() => ({ saveKeeperNotes: vi.fn() }))

vi.mock('@/shared/hooks/useAccessToken', () => ({ useAccessToken: () => async () => 'token' }))
vi.mock('@/scenario-preparation/services/sceneApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/scenario-preparation/services/sceneApi')>()),
  ...api,
}))

const notes = (text: string): RichTextDocument => ({
  root: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', text }] }] },
})

const oversize = (): RichTextDocument => notes('a'.repeat(300_000))

function setup(onDone: () => void = vi.fn(), onLeave: (saved: Promise<boolean>) => void = () => undefined) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  const hook = renderHook(() => useKeeperNotesAutosave({ campaignId: 'c1', scenarioId: 's1', sceneId: 'a1', notesVersion: 0, onDone, onLeave }), {
    wrapper,
  })
  return { ...hook, onDone, onLeave }
}

describe('keeper notes autosave', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    onlineManager.setOnline(true)
  })

  afterEach(() => {
    vi.useRealTimers()
    onlineManager.setOnline(true)
    vi.unstubAllGlobals()
  })

  it('saves one second after the last change and records the confirmed version', async () => {
    api.saveKeeperNotes.mockResolvedValue({ keeperNotes: notes('Cellar'), notesVersion: 1 })
    const { result } = setup()

    act(() => result.current.edited(notes('Cellar')))
    expect(result.current.state.status).toBe('pending')
    await act(() => vi.advanceTimersByTimeAsync(999))
    expect(api.saveKeeperNotes).not.toHaveBeenCalled()

    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(api.saveKeeperNotes).toHaveBeenCalledWith('token', 'c1', 's1', 'a1', notes('Cellar'), 0)
    await act(async () => {})
    expect(result.current.state).toEqual({ status: 'saved', baseVersion: 1 })
  })

  it('sends one save for rapid typing and re-saves changes made during the save', async () => {
    let resolveFirst!: (value: { keeperNotes: RichTextDocument | null; notesVersion: number }) => void
    api.saveKeeperNotes.mockImplementationOnce(
      () => new Promise((resolve) => (resolveFirst = resolve)),
    )
    api.saveKeeperNotes.mockResolvedValue({ keeperNotes: notes('Attic'), notesVersion: 1 })
    const { result } = setup()

    act(() => result.current.edited(notes('Cellar')))
    act(() => result.current.edited(notes('Cellar door')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(1)

    act(() => result.current.edited(notes('Attic')))
    expect(result.current.state.status).toBe('saving')
    await act(async () => resolveFirst({ keeperNotes: notes('Cellar'), notesVersion: 1 }))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(2)
    expect(api.saveKeeperNotes).toHaveBeenLastCalledWith('token', 'c1', 's1', 'a1', notes('Attic'), 1)
  })

  it('retries after 2 and 4 seconds, then fails and retries on demand', async () => {
    api.saveKeeperNotes.mockRejectedValue(new Error('The network is down'))
    const { result } = setup()

    act(() => result.current.edited(notes('Cellar')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(result.current.state.status).toBe('retrying')

    await act(() => vi.advanceTimersByTimeAsync(2000))
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(2)
    await act(() => vi.advanceTimersByTimeAsync(4000))
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(3)
    expect(result.current.state.status).toBe('failed')

    api.saveKeeperNotes.mockResolvedValue({ keeperNotes: notes('Cellar'), notesVersion: 1 })
    act(() => result.current.retryNow())
    await act(async () => {})
    expect(result.current.state).toEqual({ status: 'saved', baseVersion: 1 })
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(4)
  })

  it('restarts the attempt count when the Keeper types while retrying', async () => {
    api.saveKeeperNotes.mockRejectedValue(new Error('The network is down'))
    const { result } = setup()

    act(() => result.current.edited(notes('Cellar')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    act(() => result.current.edited(notes('Attic')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(2)
  })

  it('waits while offline and saves once back online', async () => {
    api.saveKeeperNotes.mockResolvedValue({ keeperNotes: notes('Cellar'), notesVersion: 1 })
    const { result } = setup()

    act(() => result.current.edited(notes('Cellar')))
    act(() => onlineManager.setOnline(false))
    expect(result.current.state.status).toBe('offline')
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(api.saveKeeperNotes).not.toHaveBeenCalled()

    act(() => onlineManager.setOnline(true))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(1)
    await act(async () => {})
    expect(result.current.state).toEqual({ status: 'saved', baseVersion: 1 })
  })

  it('pauses on a conflict; keeping mine saves at the newer version and reloading takes it', async () => {
    api.saveKeeperNotes.mockRejectedValueOnce(new KeeperNotesConflictError({ keeperNotes: notes('Newer'), notesVersion: 5 }))
    api.saveKeeperNotes.mockResolvedValue({ keeperNotes: notes('Mine'), notesVersion: 6 })
    const { result } = setup()

    act(() => result.current.edited(notes('Mine')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    await act(async () => {})
    expect(result.current.state.status).toBe('conflict')
    expect(result.current.state).toEqual({
      status: 'conflict',
      baseVersion: 0,
      content: notes('Mine'),
      serverNotes: notes('Newer'),
      serverVersion: 5,
    })

    act(() => result.current.keepMine())
    await act(async () => {})
    expect(api.saveKeeperNotes).toHaveBeenLastCalledWith('token', 'c1', 's1', 'a1', notes('Mine'), 5)
    await act(async () => {})
    expect(result.current.state).toEqual({ status: 'saved', baseVersion: 6 })
  })

  it('reloads the newer notes as saved', async () => {
    api.saveKeeperNotes.mockRejectedValueOnce(new KeeperNotesConflictError({ keeperNotes: notes('Newer'), notesVersion: 5 }))
    const { result } = setup()

    act(() => result.current.edited(notes('Mine')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    await act(async () => {})
    expect(result.current.state.status).toBe('conflict')

    act(() => result.current.reloadServer())
    expect(result.current.state).toEqual({ status: 'saved', baseVersion: 5 })
  })

  it('refuses invalid notes without retrying and stops on a missing Scene', async () => {
    api.saveKeeperNotes.mockRejectedValueOnce(new SceneValidationError({}))
    const first = setup()

    act(() => first.result.current.edited(notes('Cellar')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    await act(async () => {})
    expect(first.result.current.state.status).toBe('refused')
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(1)
    first.unmount()
    await act(async () => {})

    api.saveKeeperNotes.mockRejectedValueOnce(new SceneNotFoundError())
    const second = setup()
    act(() => second.result.current.edited(notes('Cellar')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    await act(async () => {})
    expect(second.result.current.state.status).toBe('gone')
  })

  it('sends nothing over the size limit until the notes fit', async () => {
    api.saveKeeperNotes.mockResolvedValue({ keeperNotes: notes('Short'), notesVersion: 1 })
    const { result } = setup()

    act(() => result.current.edited(oversize()))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(api.saveKeeperNotes).not.toHaveBeenCalled()
    expect(result.current.tooLong).toBe(true)

    act(() => result.current.edited(notes('Short')))
    expect(result.current.tooLong).toBe(false)
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(1)
  })

  it('closes at once with nothing unsaved and waits for a waiting save otherwise', async () => {
    let resolveSave!: (value: { keeperNotes: RichTextDocument | null; notesVersion: number }) => void
    api.saveKeeperNotes.mockImplementationOnce(() => new Promise((resolve) => (resolveSave = resolve)))
    const onDone = vi.fn()
    const { result } = setup(onDone)

    act(() => result.current.requestDone())
    expect(onDone).toHaveBeenCalledTimes(1)

    act(() => result.current.edited(notes('Cellar')))
    await act(async () => result.current.requestDone())
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(1)
    expect(onDone).toHaveBeenCalledTimes(1)

    await act(async () => resolveSave({ keeperNotes: notes('Cellar'), notesVersion: 1 }))
    expect(onDone).toHaveBeenCalledTimes(2)
  })

  it('stays open on a conflict and shows the hint for Done while offline', async () => {
    api.saveKeeperNotes.mockRejectedValueOnce(new KeeperNotesConflictError({ keeperNotes: notes('Newer'), notesVersion: 5 }))
    const onDone = vi.fn()
    const { result } = setup(onDone)

    act(() => result.current.edited(notes('Mine')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    await act(async () => {})
    expect(result.current.state.status).toBe('conflict')
    act(() => result.current.requestDone())
    expect(onDone).not.toHaveBeenCalled()

    act(() => result.current.reloadServer())
    act(() => onlineManager.setOnline(false))
    act(() => result.current.edited(notes('More')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(result.current.state.status).toBe('offline')
    act(() => result.current.requestDone())
    expect(onDone).not.toHaveBeenCalled()
    expect(result.current.showDoneOfflineHint).toBe(true)
  })

  it('flushes an unsaved change on unmount', async () => {
    api.saveKeeperNotes.mockResolvedValue({ keeperNotes: notes('Cellar'), notesVersion: 1 })
    const { result, unmount } = setup()

    act(() => result.current.edited(notes('Cellar')))
    unmount()

    await act(async () => {})
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(1)
    expect(api.saveKeeperNotes).toHaveBeenCalledWith('token', 'c1', 's1', 'a1', notes('Cellar'), 0)
  })

  it('never resends a refused save on Done, on finish, or on unmount', async () => {
    api.saveKeeperNotes.mockRejectedValueOnce(new SceneValidationError({ keeperNotes: 'x' }))
    const onDone = vi.fn()
    const { result, unmount } = setup(onDone)

    act(() => result.current.edited(notes('Cellar')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    await act(async () => {})
    expect(result.current.state.status).toBe('refused')

    act(() => result.current.requestDone())
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(1)
    expect(onDone).not.toHaveBeenCalled()
    expect(result.current.state.status).toBe('refused')

    await act(async () => {
      await expect(result.current.finishEditing()).resolves.toBe(false)
    })
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(1)

    unmount()
    await act(async () => {})
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(1)
  })

  it('finishEditing saves a waiting change and resolves true once confirmed', async () => {
    api.saveKeeperNotes.mockResolvedValue({ keeperNotes: notes('Cellar'), notesVersion: 1 })
    const onDone = vi.fn()
    const { result } = setup(onDone)

    act(() => result.current.edited(notes('Cellar')))
    let finished!: Promise<boolean>
    act(() => {
      finished = result.current.finishEditing()
    })
    await act(async () => {
      await expect(finished).resolves.toBe(true)
    })
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(result.current.state).toEqual({ status: 'saved', baseVersion: 1 })
  })

  it('finishEditing resolves false while offline and shows the hint', async () => {
    const onDone = vi.fn()
    const { result } = setup(onDone)

    act(() => onlineManager.setOnline(false))
    act(() => result.current.edited(notes('Cellar')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(result.current.state.status).toBe('offline')

    await act(async () => {
      await expect(result.current.finishEditing()).resolves.toBe(false)
    })
    expect(onDone).not.toHaveBeenCalled()
    expect(result.current.showDoneOfflineHint).toBe(true)
  })

  it('finishEditing resolves false on conflict and keeps the editor state', async () => {
    api.saveKeeperNotes.mockRejectedValueOnce(new KeeperNotesConflictError({ keeperNotes: notes('Newer'), notesVersion: 5 }))
    const onDone = vi.fn()
    const { result } = setup(onDone)

    act(() => result.current.edited(notes('Mine')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    await act(async () => {})
    expect(result.current.state.status).toBe('conflict')

    await act(async () => {
      await expect(result.current.finishEditing()).resolves.toBe(false)
    })
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(1)
    expect(onDone).not.toHaveBeenCalled()
    expect(result.current.state.status).toBe('conflict')
  })

  it('passes through conflict, saving, and saved when keeping mine', async () => {
    api.saveKeeperNotes.mockRejectedValueOnce(new KeeperNotesConflictError({ keeperNotes: notes('Newer'), notesVersion: 5 }))
    api.saveKeeperNotes.mockResolvedValue({ keeperNotes: notes('Mine'), notesVersion: 6 })
    const { result } = setup()

    act(() => result.current.edited(notes('Mine')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    await act(async () => {})
    expect(result.current.state.status).toBe('conflict')

    act(() => result.current.keepMine())
    expect(result.current.state.status).toBe('saving')
    await act(async () => {})
    expect(result.current.state).toEqual({ status: 'saved', baseVersion: 6 })
  })

  it('passes through offline and pending to saved when coming back online', async () => {
    api.saveKeeperNotes.mockResolvedValue({ keeperNotes: notes('Cellar'), notesVersion: 1 })
    const { result } = setup()

    act(() => onlineManager.setOnline(false))
    act(() => result.current.edited(notes('Cellar')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(result.current.state.status).toBe('offline')

    act(() => onlineManager.setOnline(true))
    expect(result.current.state.status).toBe('pending')
    await act(() => vi.advanceTimersByTimeAsync(1000))
    await act(async () => {})
    expect(result.current.state).toEqual({ status: 'saved', baseVersion: 1 })
  })

  // PBI-SPL-010 design record, single-option decision: a change typed while a save is in flight is lost on Done.
  it('Done confirms only after a change typed during the save is re-saved', async () => {
    let resolveFirst!: (value: { keeperNotes: RichTextDocument | null; notesVersion: number }) => void
    let resolveSecond!: (value: { keeperNotes: RichTextDocument | null; notesVersion: number }) => void
    api.saveKeeperNotes.mockImplementationOnce(() => new Promise((resolve) => (resolveFirst = resolve)))
    api.saveKeeperNotes.mockImplementationOnce(() => new Promise((resolve) => (resolveSecond = resolve)))
    const onDone = vi.fn()
    const { result } = setup(onDone)

    act(() => result.current.edited(notes('Cellar')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(1)

    act(() => result.current.edited(notes('Cellar door')))
    let finished!: Promise<boolean>
    act(() => {
      finished = result.current.finishEditing()
    })

    await act(async () => resolveFirst({ keeperNotes: notes('Cellar'), notesVersion: 1 }))
    await act(async () => {})
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(2)
    expect(api.saveKeeperNotes).toHaveBeenLastCalledWith('token', 'c1', 's1', 'a1', notes('Cellar door'), 1)
    expect(onDone).not.toHaveBeenCalled()

    await act(async () => resolveSecond({ keeperNotes: notes('Cellar door'), notesVersion: 2 }))
    await act(async () => {
      await expect(finished).resolves.toBe(true)
    })
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(result.current.state).toEqual({ status: 'saved', baseVersion: 2 })
  })

  // PBI-SPL-010 design record: saveNow sends at once and confirms only the latest content.
  it('saveNow confirms an idle or saved editor at once without sending', async () => {
    api.saveKeeperNotes.mockResolvedValue({ keeperNotes: notes('Cellar'), notesVersion: 1 })
    const { result } = setup()

    await act(async () => {
      await expect(result.current.saveNow()).resolves.toBe(true)
    })
    expect(api.saveKeeperNotes).not.toHaveBeenCalled()
  })

  it('saveNow sends a waiting change at once and resolves true once confirmed', async () => {
    api.saveKeeperNotes.mockResolvedValue({ keeperNotes: notes('Cellar'), notesVersion: 1 })
    const onDone = vi.fn()
    const { result } = setup(onDone)

    act(() => result.current.edited(notes('Cellar')))
    let saved!: Promise<boolean>
    act(() => {
      saved = result.current.saveNow()
    })
    // The mutation reads its token first, so the send lands after a microtask, not the 1 s debounce.
    await act(async () => {})
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(1)
    await act(async () => {
      await expect(saved).resolves.toBe(true)
    })
    expect(result.current.state).toEqual({ status: 'saved', baseVersion: 1 })
    expect(onDone).not.toHaveBeenCalled()
  })

  it('saveNow resolves false at once on a failed save without touching Done', async () => {
    api.saveKeeperNotes.mockRejectedValue(new Error('The network is down'))
    const onDone = vi.fn()
    const { result } = setup(onDone)

    act(() => result.current.edited(notes('Cellar')))
    let saved!: Promise<boolean>
    act(() => {
      saved = result.current.saveNow()
    })
    await act(async () => {
      await expect(saved).resolves.toBe(false)
    })
    expect(result.current.state.status).toBe('retrying')
    expect(onDone).not.toHaveBeenCalled()
    expect(result.current.showDoneOfflineHint).toBe(false)
  })

  it('saveNow resolves false at once while offline without sending', async () => {
    const { result } = setup()

    act(() => onlineManager.setOnline(false))
    act(() => result.current.edited(notes('Cellar')))
    await act(async () => {
      await expect(result.current.saveNow()).resolves.toBe(false)
    })
    expect(api.saveKeeperNotes).not.toHaveBeenCalled()
  })

  it('saveNow resolves false at once on conflict without sending again', async () => {
    api.saveKeeperNotes.mockRejectedValueOnce(new KeeperNotesConflictError({ keeperNotes: notes('Newer'), notesVersion: 5 }))
    const { result } = setup()

    act(() => result.current.edited(notes('Mine')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    await act(async () => {})
    expect(result.current.state.status).toBe('conflict')

    await act(async () => {
      await expect(result.current.saveNow()).resolves.toBe(false)
    })
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(1)
  })

  it('saveNow resolves false at once when refused, gone, or too long', async () => {
    api.saveKeeperNotes.mockRejectedValueOnce(new SceneValidationError({}))
    const { result } = setup()

    act(() => result.current.edited(notes('Cellar')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    await act(async () => {})
    expect(result.current.state.status).toBe('refused')
    await act(async () => {
      await expect(result.current.saveNow()).resolves.toBe(false)
    })
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(1)

    const gone = setup()
    api.saveKeeperNotes.mockRejectedValueOnce(new SceneNotFoundError())
    act(() => gone.result.current.edited(notes('Cellar')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    await act(async () => {})
    expect(gone.result.current.state.status).toBe('gone')
    await act(async () => {
      await expect(gone.result.current.saveNow()).resolves.toBe(false)
    })
    gone.unmount()

    const long = setup()
    act(() => long.result.current.edited(oversize()))
    await act(async () => {
      await expect(long.result.current.saveNow()).resolves.toBe(false)
    })
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(2)
    expect(long.result.current.tooLong).toBe(true)
    long.unmount()
  })

  it('a second saveNow joins the same wait', async () => {
    let resolveSave!: (value: { keeperNotes: RichTextDocument | null; notesVersion: number }) => void
    api.saveKeeperNotes.mockImplementationOnce(() => new Promise((resolve) => (resolveSave = resolve)))
    const { result } = setup()

    act(() => result.current.edited(notes('Cellar')))
    let first!: Promise<boolean>
    let second!: Promise<boolean>
    act(() => {
      first = result.current.saveNow()
      second = result.current.saveNow()
    })
    await act(async () => {})
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(1)

    await act(async () => resolveSave({ keeperNotes: notes('Cellar'), notesVersion: 1 }))
    await act(async () => {
      await expect(first).resolves.toBe(true)
      await expect(second).resolves.toBe(true)
    })
  })

  // PBI-SPL-010 design record: onLeave reports the unmount save outcome only when something was unsaved.
  it('onLeave reports a confirmed unmount save', async () => {
    api.saveKeeperNotes.mockResolvedValue({ keeperNotes: notes('Cellar'), notesVersion: 1 })
    const left: Promise<boolean>[] = []
    const { result, unmount } = setup(vi.fn(), (saved) => {
      left.push(saved)
    })

    act(() => result.current.edited(notes('Cellar')))
    unmount()

    expect(left).toHaveLength(1)
    await act(async () => {
      await expect(left[0]).resolves.toBe(true)
    })
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(1)
  })

  it('onLeave is silent with nothing unsaved and false for a refused save', async () => {
    api.saveKeeperNotes.mockRejectedValueOnce(new SceneValidationError({}))
    const left: Promise<boolean>[] = []
    const idle = setup(vi.fn(), (saved) => {
      left.push(saved)
    })
    idle.unmount()
    expect(left).toHaveLength(0)

    const { result, unmount } = setup(vi.fn(), (saved) => {
      left.push(saved)
    })
    act(() => result.current.edited(notes('Cellar')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    await act(async () => {})
    expect(result.current.state.status).toBe('refused')
    unmount()

    expect(left).toHaveLength(1)
    await act(async () => {
      await expect(left[0]).resolves.toBe(false)
    })
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(1)
  })

  // PBI-SPL-010 design record, single-option decision: a change typed while a save is in flight is lost on unmount.
  it('unmount chains a change typed during the save on the in-flight save', async () => {
    let resolveFirst!: (value: { keeperNotes: RichTextDocument | null; notesVersion: number }) => void
    api.saveKeeperNotes.mockImplementationOnce(() => new Promise((resolve) => (resolveFirst = resolve)))
    api.saveKeeperNotes.mockResolvedValue({ keeperNotes: notes('Cellar door'), notesVersion: 2 })
    const { result, unmount } = setup()

    act(() => result.current.edited(notes('Cellar')))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    act(() => result.current.edited(notes('Cellar door')))
    unmount()

    await act(async () => resolveFirst({ keeperNotes: notes('Cellar'), notesVersion: 1 }))
    await act(async () => {})
    expect(api.saveKeeperNotes).toHaveBeenCalledTimes(2)
    expect(api.saveKeeperNotes).toHaveBeenLastCalledWith('token', 'c1', 's1', 'a1', notes('Cellar door'), 1)
  })
})
