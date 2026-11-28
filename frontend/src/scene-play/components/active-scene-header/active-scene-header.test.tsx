import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useKeeperNotesFlush } from '@/scene-play/providers/keeper-notes-flush/keeper-notes-flush-context'
import { KeeperNotesFlushProvider } from '@/scene-play/providers/keeper-notes-flush/keeper-notes-flush-provider'
import { NoActiveSceneError } from '@/scene-play/services/activeSceneApi'
import type { KeeperActiveScene } from '@/scene-play/types/ActiveScene'

import { ActiveSceneHeader } from './active-scene-header'

// specs/scene-play/ux.md sections 21.2 and 24.1; SPL-UX-47, SPL-UX-70, SPL-A11Y-16, SPL-A11Y-27.
const { mockUseFinish, mockUseWaitingRolls, finishMutate, finishReset } = vi.hoisted(() => ({ mockUseFinish: vi.fn(), mockUseWaitingRolls: vi.fn(), finishMutate: vi.fn(), finishReset: vi.fn() }))

vi.mock('@tanstack/react-router', async () => (await import('@/shared/test-support/routerMock')).routerMock)
vi.mock('@/scene-play/hooks/useActiveScene', () => ({ useFinishActiveScene: mockUseFinish }))
vi.mock('@/roll-requests/hooks/useRollRequests', () => ({ useActiveSceneRollRequests: mockUseWaitingRolls }))

const scene: KeeperActiveScene = {
  kind: 'keeper',
  sceneId: 's1',
  scenarioId: 'p1',
  scenarioTitle: 'The Haunting',
  title: 'The Corbitt House',
  location: 'Arkham, Boston Road',
  startedAt: '2026-10-28T19:40:00Z',
  investigatorsPresent: [{ id: 'i1', name: 'Harvey Walters' }],
  reveals: [],
}

function FlushStub({ saveNow }: { saveNow: () => Promise<boolean> }) {
  const flush = useKeeperNotesFlush()
  useEffect(
    () => flush.register({ title: scene.title, scenarioId: scene.scenarioId, sceneId: scene.sceneId, saveNow }),
    [flush, saveNow],
  )
  return null
}

const finishing = (overrides: Record<string, unknown> = {}) => ({ mutate: finishMutate, reset: finishReset, isPending: false, isError: false, error: null, ...overrides })

describe('ActiveSceneHeader', () => {
  const onFinished = vi.fn()
  const onAlreadyFinished = vi.fn()
  const renderHeader = (
    compact = false,
    saveNow: () => Promise<boolean> = () => Promise.resolve(true),
    headerScene: KeeperActiveScene = scene,
  ) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    return render(
      <QueryClientProvider client={client}>
        <KeeperNotesFlushProvider campaignId="c1">
          <ActiveSceneHeader
            campaignId="c1"
            scene={headerScene}
            compact={compact}
            headingRef={{ current: null }}
            onFinished={onFinished}
            onAlreadyFinished={onAlreadyFinished}
          />
          <FlushStub saveNow={saveNow} />
        </KeeperNotesFlushProvider>
      </QueryClientProvider>,
    )
  }

  beforeEach(() => {
    vi.clearAllMocks()
    mockUseFinish.mockReturnValue(finishing())
    mockUseWaitingRolls.mockReturnValue({ data: [] })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the title, Active status, and start time on one heading, with "Finish Scene" beside it (SPL-UX-47)', () => {
    renderHeader()

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1, name: 'The Corbitt House' })).toBeInTheDocument()
    expect(screen.getByText('Active')).toBeInTheDocument()
    expect(screen.getByText('Started').parentElement?.querySelector('time')).toHaveAttribute('datetime', '2026-10-28T19:40:00Z')
    expect(screen.getByRole('button', { name: 'Finish Scene' })).toBeInTheDocument()
  })

  it('shows the Scenario with its link and the location on Run only (SPL-UX-47)', () => {
    const { unmount } = renderHeader(false)

    expect(screen.getByText('Scenario: The Haunting')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open in Scenario' })).toHaveAttribute('href', '/campaigns/c1/scenarios/p1/scenes/s1')
    expect(screen.getByText('Location').nextElementSibling).toHaveTextContent('Arkham, Boston Road')
    unmount()

    renderHeader(true)

    expect(screen.queryByText('Scenario: The Haunting')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Open in Scenario' })).not.toBeInTheDocument()
    expect(screen.queryByText('Location')).not.toBeInTheDocument()
  })

  it('omits the location when there is none', () => {
    renderHeader(false, () => Promise.resolve(true), { ...scene, location: '' })

    expect(screen.queryByText('Location')).not.toBeInTheDocument()
  })

  it('finishes after confirmation and tells the page the title with the notes saved', async () => {
    renderHeader(true)

    await userEvent.click(screen.getByRole('button', { name: 'Finish Scene' }))
    expect(screen.getByRole('alertdialog', { name: 'Finish The Corbitt House?' })).toBeInTheDocument()
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Finish Scene' }))
    await act(async () => {})
    finishMutate.mock.calls[0][1].onSuccess()

    expect(finishMutate).toHaveBeenCalledTimes(1)
    expect(onFinished).toHaveBeenCalledWith('The Corbitt House', { notesSaved: true })
  })

  // specs/scene-play/ux.md section 25.2 (SPL-UX-81, SPL-UX-82): the finish waits for the pending notes first.
  it('reads "Finishing..." while the notes flush and finishes once the flush confirms', async () => {
    let resolveSave!: (saved: boolean) => void
    renderHeader(true, () => new Promise((resolve) => (resolveSave = resolve)))

    await userEvent.click(screen.getByRole('button', { name: 'Finish Scene' }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Finish Scene' }))

    expect(screen.getByRole('button', { name: 'Finishing...' })).toBeInTheDocument()
    expect(finishMutate).not.toHaveBeenCalled()

    await act(async () => resolveSave(true))
    await act(async () => {})
    expect(finishMutate).toHaveBeenCalledTimes(1)
    finishMutate.mock.calls[0][1].onSuccess()
    expect(onFinished).toHaveBeenCalledWith('The Corbitt House', { notesSaved: true })
  })

  it('still finishes when the notes are not saved, reporting them unsaved', async () => {
    renderHeader(true, () => Promise.resolve(false))

    await userEvent.click(screen.getByRole('button', { name: 'Finish Scene' }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Finish Scene' }))
    await act(async () => {})
    expect(finishMutate).toHaveBeenCalledTimes(1)
    finishMutate.mock.calls[0][1].onSuccess()

    expect(onFinished).toHaveBeenCalledWith('The Corbitt House', { notesSaved: false })
  })

  it('finishes after five seconds when the notes flush hangs', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    renderHeader(true, () => new Promise(() => undefined))

    await userEvent.click(screen.getByRole('button', { name: 'Finish Scene' }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Finish Scene' }))

    expect(screen.getByRole('button', { name: 'Finishing...' })).toBeInTheDocument()
    expect(finishMutate).not.toHaveBeenCalled()

    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(finishMutate).toHaveBeenCalledTimes(1)
  })

  it('keeps the Scene Active when the dialog is cancelled, and returns focus to Finish Scene', async () => {
    renderHeader()

    await userEvent.click(screen.getByRole('button', { name: 'Finish Scene' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(finishMutate).not.toHaveBeenCalled()
    expect(onFinished).not.toHaveBeenCalled()
    expect(await screen.findByRole('button', { name: 'Finish Scene' })).toHaveFocus()
  })

  it('tells the page when the Scene had already been finished elsewhere (409)', async () => {
    renderHeader()

    await userEvent.click(screen.getByRole('button', { name: 'Finish Scene' }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Finish Scene' }))
    await act(async () => {})
    finishMutate.mock.calls[0][1].onError(new NoActiveSceneError())

    expect(onAlreadyFinished).toHaveBeenCalledTimes(1)
    expect(onFinished).not.toHaveBeenCalled()
  })

  it('shows a failure inside the dialog and reads "Finishing..." while in flight', async () => {
    mockUseFinish.mockReturnValue(finishing({ isPending: true, isError: true, error: new Error('boom') }))
    renderHeader()

    await userEvent.click(screen.getByRole('button', { name: 'Finish Scene' }))

    expect(screen.getByRole('alert')).toHaveTextContent("We couldn't finish the Scene. Try again.")
    expect(screen.getByRole('button', { name: 'Finishing...' })).toBeDisabled()
  })

  it('passes the live waiting count to the finish dialog (SPL-UX-70)', async () => {
    mockUseWaitingRolls.mockReturnValue({
      data: [
        {
          id: 'r1',
          target: { kind: 'Skill', skill: 'Spot Hidden', specialization: null, characteristic: null },
          message: null,
          visibility: 'Public',
          difficulty: 'Regular',
          bonusDice: 0,
          penaltyDice: 0,
          createdAt: '2026-11-14T19:21:00Z',
          requestedRolls: [
            { investigatorId: 'i1', investigatorName: 'Harvey Walters', targetValue: 60, usesBaseValue: false, canEarnExperienceCheck: true, difficulty: 'Regular', bonusDice: 0, penaltyDice: 0, status: 'Waiting', rolls: [] },
            { investigatorId: 'i2', investigatorName: 'Lucy Ward', targetValue: 45, usesBaseValue: false, canEarnExperienceCheck: true, difficulty: 'Regular', bonusDice: 0, penaltyDice: 0, status: 'Rolled', rolls: [] },
          ],
        },
      ],
    })
    renderHeader()

    await userEvent.click(screen.getByRole('button', { name: 'Finish Scene' }))

    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(/1 waiting roll will be cancelled\./)
  })
})
