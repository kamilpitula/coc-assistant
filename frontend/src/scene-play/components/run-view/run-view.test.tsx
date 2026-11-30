import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ClosingRollCounts } from '@/roll-requests/services/waitingRollCount'
import { KeeperNotesFlushProvider } from '@/scene-play/providers/keeper-notes-flush/keeper-notes-flush-provider'
import type { KeeperActiveScene } from '@/scene-play/types/ActiveScene'
import { SidePanelScopeProvider } from '@/shared/components/side-panel/side-panel-scope'

import { RunView } from './run-view'

// specs/scene-play/ux.md sections 21.3 and 21.10; SPL-UX-40, SPL-UX-50; specs/roll-requests/ux.md section 2, RR-UX-1.
const { notesProps, presentProps, wallProps, formProps, waitingProps, mockUseScene, mockUseCampaign, mockOpen } = vi.hoisted(() => ({
  notesProps: { current: null as null | Record<string, unknown> },
  presentProps: { current: null as null | Record<string, unknown> },
  wallProps: { current: null as null | Record<string, unknown> },
  formProps: { current: null as null | Record<string, unknown> },
  waitingProps: { current: null as null | Record<string, unknown> },
  mockUseScene: vi.fn(),
  mockUseCampaign: vi.fn(),
  mockOpen: vi.fn(),
}))

vi.mock('@tanstack/react-router', async () => (await import('@/shared/test-support/routerMock')).routerMock)
vi.mock('@/scenario-preparation/hooks/useScenes', () => ({ useScene: mockUseScene }))
vi.mock('@/campaign-play/hooks/useCampaign', () => ({ useCampaign: mockUseCampaign }))
vi.mock('@/shared/hooks/useSidePanel', () => ({ useSidePanel: () => ({ panel: null, open: mockOpen, close: vi.fn() }) }))
vi.mock('@/scenario-preparation/components/keeper-notes-section/keeper-notes-section', () => ({
  KeeperNotesSection: (props: Record<string, unknown>) => {
    notesProps.current = props
    return (
      <section aria-labelledby="notes-stub-heading">
        <h2 id="notes-stub-heading">Keeper notes</h2>
      </section>
    )
  },
}))
vi.mock('@/scene-play/components/investigators-present-section/investigators-present-section', () => ({
  InvestigatorsPresentSection: (props: Record<string, unknown>) => {
    presentProps.current = props
    return (
      <section aria-labelledby="present-stub-heading">
        <h2 id="present-stub-heading">Investigators present</h2>
      </section>
    )
  },
}))
vi.mock('@/roll-requests/components/roll-request-form/roll-request-form', () => ({
  RollRequestForm: (props: Record<string, unknown>) => {
    formProps.current = props
    return (
      <section aria-labelledby="form-stub-heading">
        <h2 id="form-stub-heading">Request a roll</h2>
      </section>
    )
  },
}))
vi.mock('@/roll-requests/components/waiting-rolls/waiting-rolls', () => ({
  WaitingRolls: (props: Record<string, unknown>) => {
    waitingProps.current = props
    return (
      <section aria-labelledby="waiting-stub-heading">
        <h2 id="waiting-stub-heading">Waiting rolls</h2>
      </section>
    )
  },
}))
vi.mock('@/scene-play/components/active-scene-wall/active-scene-wall', () => ({
  ActiveSceneWall: (props: Record<string, unknown>) => {
    wallProps.current = props
    return (
      <section aria-labelledby="wall-stub-heading">
        <h2 id="wall-stub-heading">Wall</h2>
      </section>
    )
  },
}))

const scene: KeeperActiveScene = {
  kind: 'keeper',
  sceneId: 's1',
  scenarioId: 'p1',
  scenarioTitle: 'The Haunting',
  title: 'The Corbitt House',
  location: '',
  startedAt: '2026-10-28T19:40:00Z',
  investigatorsPresent: [{ id: 'i1', name: 'Harvey Walters' }],
  reveals: [],
}

function renderRun(callbacks: {
  onPresentSaved?: () => void
  onWallEntryAdded?: () => void
  onFinishedMeanwhile?: () => void
  onRollRequested?: (message: string) => void
} = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <KeeperNotesFlushProvider campaignId="c1">
        <SidePanelScopeProvider>{children}</SidePanelScopeProvider>
      </KeeperNotesFlushProvider>
    </QueryClientProvider>
  )
  return render(
    <RunView
      campaignId="c1"
      scene={scene}
      onPresentSaved={(callbacks.onPresentSaved ?? vi.fn()) as (closing: ClosingRollCounts) => void}
      onWallEntryAdded={callbacks.onWallEntryAdded ?? vi.fn()}
      onFinishedMeanwhile={callbacks.onFinishedMeanwhile ?? vi.fn()}
      onRollRequested={callbacks.onRollRequested ?? vi.fn()}
    />,
    { wrapper },
  )
}

describe('RunView', () => {
  beforeEach(() => {
    mockUseScene.mockReturnValue({ data: { keeperNotes: null, notesVersion: 3 }, isError: false })
    mockUseCampaign.mockReturnValue({ data: { id: 'c1', role: 'Keeper' } })
  })

  it('shows Keeper notes before Investigators present, and no material (SPL-UX-40)', () => {
    renderRun()

    const notes = screen.getByRole('region', { name: 'Keeper notes' })
    const present = screen.getByRole('region', { name: 'Investigators present' })
    expect(notes.compareDocumentPosition(present) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Handouts' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Non-Player Entities' })).not.toBeInTheDocument()
  })

  it('shows the Wall after Investigators present in the DOM (SPL-UX-50)', () => {
    renderRun()

    const present = screen.getByRole('region', { name: 'Investigators present' })
    const wall = screen.getByRole('region', { name: 'Wall' })
    expect(present.compareDocumentPosition(wall) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('shows Request a roll and Waiting rolls between Keeper notes and Investigators present (RR-UX-1)', () => {
    const onFinishedMeanwhile = vi.fn()
    const onRollRequested = vi.fn()
    renderRun({ onFinishedMeanwhile, onRollRequested })

    const order = ['Keeper notes', 'Request a roll', 'Waiting rolls', 'Investigators present', 'Wall'].map((name) =>
      screen.getByRole('region', { name }),
    )
    for (let index = 0; index < order.length - 1; index += 1) {
      expect(order[index].compareDocumentPosition(order[index + 1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
    expect(formProps.current).toMatchObject({
      campaignId: 'c1',
      investigators: scene.investigatorsPresent,
      onRequested: onRollRequested,
      onNoActiveScene: onFinishedMeanwhile,
    })
    expect(waitingProps.current).toMatchObject({ campaignId: 'c1' })
  })

  // specs/scene-play/ux.md section 25.1 (SPL-UX-78, SPL-UX-83): Run edits the Scene read through the shared section.
  it('renders the shared notes section collapsible with the Scene read (SPL-UX-78)', () => {
    renderRun()

    expect(notesProps.current).toMatchObject({
      campaignId: 'c1',
      scenarioId: scene.scenarioId,
      sceneId: scene.sceneId,
      keeperNotes: null,
      notesVersion: 3,
      collapsible: true,
    })
    expect(notesProps.current?.sectionRef).toBeDefined()
    expect(notesProps.current?.onLeave).toEqual(expect.any(Function))
  })

  // specs/mentions/spec.md, Click (PBI-MEN-003): a Mention of linked material opens its side panel; Run stays open.
  it('passes mentionPanels that open a linked Item Mention in the side panel without leaving Run', () => {
    mockUseScene.mockReturnValue({
      data: {
        keeperNotes: null,
        notesVersion: 3,
        status: 'Active',
        investigatorsPresent: [],
        nonPlayerEntityLinks: [],
        itemLinks: [{ id: 'l1', item: { id: 'k1', name: "Walter Corbitt's diary", holder: null, handouts: [] } }],
        handouts: [],
        keeperNotesMentions: [],
      },
      isError: false,
    })
    renderRun()

    const panels = notesProps.current?.mentionPanels as {
      panelOf: (target: unknown) => unknown
      openPanel: (panel: unknown, trigger: unknown) => void
    }
    expect(panels).toBeDefined()
    expect(panels.panelOf({ targetType: 'Item', targetId: 'k1', ownerType: null, ownerId: null })).toEqual({ type: 'item', itemId: 'k1' })
    expect(panels.panelOf({ targetType: 'Item', targetId: 'ring', ownerType: null, ownerId: null })).toBeNull()

    const trigger = document.createElement('a')
    panels.openPanel({ type: 'item', itemId: 'k1' }, trigger)
    expect(mockOpen).toHaveBeenCalledWith({ type: 'item', itemId: 'k1' }, trigger)
    expect(screen.getByRole('heading', { name: 'Keeper notes' })).toBeInTheDocument()
  })

  it('passes the Scene to both regions and the Wall its add callback (SPL-UX-40)', () => {
    const onPresentSaved = vi.fn()
    const onWallEntryAdded = vi.fn()
    const onFinishedMeanwhile = vi.fn()
    renderRun({ onPresentSaved, onWallEntryAdded, onFinishedMeanwhile })

    expect(presentProps.current).toMatchObject({ campaignId: 'c1', scene, onSaved: onPresentSaved, onFinishedMeanwhile })
    expect(wallProps.current).toMatchObject({ campaignId: 'c1', viewerRole: 'Keeper', onWallEntryAdded })
  })
})
