import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import { useEffect, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { activeSceneQueryKeys } from '@/scene-play/services/activeSceneApi'
import type { ActiveScene, KeeperActiveScene } from '@/scene-play/types/ActiveScene'

import { useKeeperNotesFlush, type KeeperNotesFlushValue } from './keeper-notes-flush-context'
import { KeeperNotesFlushProvider } from './keeper-notes-flush-provider'

// PBI-SPL-010 design record D2: Finish flushes Run's notes editor, and the unsaved-notes Alert reaches the
// no-Active-Scene view only once the Scene has stopped being Active.
const scene: KeeperActiveScene = {
  kind: 'keeper',
  sceneId: 'a1',
  scenarioId: 's1',
  scenarioTitle: 'The Haunting',
  title: 'The Corbitt House',
  location: '',
  startedAt: '2026-10-28T19:40:00Z',
  investigatorsPresent: [],
  reveals: [],
}

const sceneRef = { title: scene.title, scenarioId: scene.scenarioId, sceneId: scene.sceneId }

function setup(cached: ActiveScene | null | undefined, children: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  if (cached !== undefined) {
    client.setQueryData(activeSceneQueryKeys.detail('c1'), cached)
  }
  const probeRef = { current: null as KeeperNotesFlushValue | null }
  function Probe() {
    const flush = useKeeperNotesFlush()
    useEffect(() => {
      probeRef.current = flush
    }, [flush])
    return <p>{flush.unsavedNotes === null ? 'no Alert' : `Alert for ${flush.unsavedNotes.title}`}</p>
  }
  function frame(children: ReactNode) {
    return (
      <QueryClientProvider client={client}>
        <KeeperNotesFlushProvider campaignId="c1">
          <Probe />
          {children}
        </KeeperNotesFlushProvider>
      </QueryClientProvider>
    )
  }
  const { rerender } = render(frame(children))
  return { probe: probeRef, rerender: (next: ReactNode) => rerender(frame(next)) }
}

function Registrant({ saveNow }: { saveNow: () => Promise<boolean> }) {
  const flush = useKeeperNotesFlush()
  useEffect(
    () => flush.register({ title: scene.title, scenarioId: scene.scenarioId, sceneId: scene.sceneId, saveNow }),
    [flush, saveNow],
  )
  return null
}

describe('KeeperNotesFlushProvider', () => {
  it('flushBeforeFinish resolves true with nothing registered', async () => {
    const { probe } = setup(null, null)

    await act(async () => {
      await expect(probe.current?.flushBeforeFinish()).resolves.toBe(true)
    })
    expect(screen.getByText('no Alert')).toBeInTheDocument()
  })

  it('flushBeforeFinish confirms the registered editor and forgets it after unregister', async () => {
    const saveNow = vi.fn().mockResolvedValue(true)
    const { probe, rerender } = setup(null, <Registrant saveNow={saveNow} />)

    await act(async () => {
      await expect(probe.current?.flushBeforeFinish()).resolves.toBe(true)
    })
    expect(saveNow).toHaveBeenCalledTimes(1)

    rerender(null)
    await act(async () => {
      await expect(probe.current?.flushBeforeFinish()).resolves.toBe(true)
    })
    expect(saveNow).toHaveBeenCalledTimes(1)
  })

  it('a leave report shows the Alert only when the Active Scene cache is null', async () => {
    const { probe } = setup(scene, null)

    act(() => {
      probe.current?.reportLeave(sceneRef, Promise.resolve(false))
    })
    await act(async () => {})
    expect(screen.getByText('no Alert')).toBeInTheDocument()

    const gone = setup(null, null)
    act(() => {
      gone.probe.current?.reportLeave(sceneRef, Promise.resolve(false))
    })
    await act(async () => {})
    expect(screen.getByText('Alert for The Corbitt House')).toBeInTheDocument()
  })

  it('a confirmed leave and markUnsaved with clear set the Alert', async () => {
    const { probe } = setup(null, null)

    act(() => {
      probe.current?.reportLeave(sceneRef, Promise.resolve(true))
    })
    await act(async () => {})
    expect(screen.getByText('no Alert')).toBeInTheDocument()

    act(() => {
      probe.current?.markUnsaved(sceneRef)
    })
    expect(screen.getByText('Alert for The Corbitt House')).toBeInTheDocument()

    act(() => {
      probe.current?.clear()
    })
    expect(screen.getByText('no Alert')).toBeInTheDocument()
  })

  it('throws outside the provider', () => {
    expect(() => render(<Registrant saveNow={() => Promise.resolve(true)} />)).toThrow(
      'useKeeperNotesFlush must be used inside a KeeperNotesFlushProvider',
    )
  })
})
