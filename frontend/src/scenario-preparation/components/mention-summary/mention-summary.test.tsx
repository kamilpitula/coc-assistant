import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useKeeperInvestigator } from '@/campaign-play/hooks/useKeeperInvestigators'
import { MentionSummary, type MentionSummaryMaterial } from '@/scenario-preparation/components/mention-summary/mention-summary'
import { useMentionTargets } from '@/scenario-preparation/hooks/useMentionTargets'
import { useHumanNpc, useMythosCreature } from '@/scenario-preparation/hooks/useNonPlayerEntities'
import { useItem } from '@/scenario-preparation/hooks/useItems'
import type { MentionNameEntry } from '@/shared/components/mention-chip/mention-names-context'
import { MentionNamesProvider } from '@/shared/components/mention-chip/mention-names-provider'

vi.mock('@/campaign-play/hooks/useKeeperInvestigators', () => ({ useKeeperInvestigator: vi.fn() }))
vi.mock('@/scenario-preparation/hooks/useNonPlayerEntities', () => ({ useHumanNpc: vi.fn(), useMythosCreature: vi.fn() }))
vi.mock('@/scenario-preparation/hooks/useItems', () => ({ useItem: vi.fn() }))
vi.mock('@/scenario-preparation/hooks/useMentionTargets', () => ({ useMentionTargets: vi.fn() }))

const keeperInvestigatorMock = vi.mocked(useKeeperInvestigator)
const humanNpcMock = vi.mocked(useHumanNpc)
const mythosCreatureMock = vi.mocked(useMythosCreature)
const itemMock = vi.mocked(useItem)
const mentionTargetsMock = vi.mocked(useMentionTargets)

const material: MentionSummaryMaterial = {
  campaignId: 'c1',
  sceneId: 'a1',
  status: 'Active',
  investigatorsPresent: ['i1'],
  nonPlayerEntityLinks: [{ id: 'l1', nonPlayerEntity: { id: 'n1', type: 'HumanNpc', name: 'Mr. Knott' }, playerFacingName: 'The landlord', playerFacingDescription: null }],
  itemLinks: [{ id: 'l2', item: { id: 'k1', name: "Walter Corbitt's diary", holder: { investigatorId: 'i1' }, handouts: [] } }],
  handouts: [{ id: 'h1', kind: 'ReadAloud', visibility: 'PlayerFacing', title: 'Diary page' }],
}

const targets = {
  investigators: [{ id: 'i1', name: 'Harvey Walters' }],
  nonPlayerEntities: [],
  items: [],
  handouts: [{ id: 'h1', kind: 'ReadAloud', visibility: 'PlayerFacing', title: 'Diary page', owner: { type: 'Scene', id: 'a1', title: 'The Corbitt House', scenarioTitle: 'The Haunting' } }],
} as const

function entry(overrides: Partial<MentionNameEntry> = {}): MentionNameEntry {
  return { targetType: 'HumanNpc', targetId: 'n1', ownerType: null, ownerId: null, ownerScenarioId: null, name: 'Mr. Knott', revealedToPresentCount: null, ...overrides }
}

function renderSummary(targetType: MentionNameEntry['targetType'], targetId: string, names: MentionNameEntry[], owner?: { ownerType: 'Scene' | 'Item'; ownerId: string }) {
  return render(
    <MentionNamesProvider mentions={names}>
      <MentionSummary target={{ targetType, targetId, ownerType: owner?.ownerType ?? null, ownerId: owner?.ownerId ?? null }} material={material} />
    </MentionNamesProvider>,
  )
}

describe('mention summary', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows an Investigator with its presence', () => {
    keeperInvestigatorMock.mockReturnValue({
      data: { playerName: 'Harvey Walters', characterSheet: { occupation: { name: 'Doctor of Medicine', custom: null }, derived: { hitPoints: 12, magicPoints: 12, luck: 65, sanity: { current: 55, maximum: 99 } } } },
      isPending: false,
      isError: false,
    } as never)
    renderSummary('Investigator', 'i1', [entry({ targetType: 'Investigator', targetId: 'i1', name: 'Harvey Walters' })])

    expect(screen.getByText('Harvey Walters', { selector: 'dd' })).toBeInTheDocument()
    expect(screen.getByText('Present')).toBeInTheDocument()
  })

  it('shows a Human NPC with its first linked Player-facing name', () => {
    humanNpcMock.mockReturnValue({ data: { age: 62, details: { shortDescription: 'The landlord, all smiles.' } }, isPending: false, isError: false } as never)
    renderSummary('HumanNpc', 'n1', [entry()])

    expect(screen.getByText('The landlord')).toBeInTheDocument()
  })

  it('shows a Mythos Creature with its kind', () => {
    mythosCreatureMock.mockReturnValue({
      data: { details: { creatureKind: 'Mythos', descriptionAndSensoryCues: 'A hunched figure.' } },
      isPending: false,
      isError: false,
    } as never)
    renderSummary('MythosCreature', 'm1', [entry({ targetType: 'MythosCreature', targetId: 'm1', name: 'Ghoul' })])

    expect(screen.getByText('Mythos')).toBeInTheDocument()
  })

  it('shows an Item with its holder and played state', () => {
    itemMock.mockReturnValue({
      data: { holder: { investigatorId: 'i1' }, scenes: [{ status: 'Active' }], playerFacingDescription: { root: { type: 'root', children: [] } } },
      isPending: false,
      isError: false,
    } as never)
    mentionTargetsMock.mockReturnValue({ data: targets, isPending: false, isError: false } as never)
    renderSummary('Item', 'k1', [entry({ targetType: 'Item', targetId: 'k1', name: "Walter Corbitt's diary" })])

    expect(screen.getByText('Harvey Walters')).toBeInTheDocument()
    expect(screen.getByText('Part of a Scene that has been played')).toBeInTheDocument()
  })

  it('shows a Handout with its owner and Reveal status, and makes no per-chip read', () => {
    mentionTargetsMock.mockReturnValue({ data: targets, isPending: false, isError: false } as never)
    renderSummary('Handout', 'h1', [entry({ targetType: 'Handout', targetId: 'h1', ownerType: 'Scene', ownerId: 'a1', name: 'Diary page', revealedToPresentCount: 2 })], {
      ownerType: 'Scene',
      ownerId: 'a1',
    })

    expect(screen.getByText('Read-aloud')).toBeInTheDocument()
    expect(screen.getByText('Revealed to 2 of 1 present')).toBeInTheDocument()
    expect(keeperInvestigatorMock).not.toHaveBeenCalled()
    expect(humanNpcMock).not.toHaveBeenCalled()
    expect(mythosCreatureMock).not.toHaveBeenCalled()
    expect(itemMock).not.toHaveBeenCalled()
  })

  it('shows the failure copy on a query error or a missing target', () => {
    keeperInvestigatorMock.mockReturnValue({ data: undefined, isPending: false, isError: true } as never)
    renderSummary('Investigator', 'i1', [entry({ targetType: 'Investigator', targetId: 'i1', name: 'Harvey Walters' })])

    expect(screen.getByText("Couldn't load this summary.")).toBeInTheDocument()

    keeperInvestigatorMock.mockReturnValue({ data: null, isPending: false, isError: false } as never)
    renderSummary('Investigator', 'i1', [entry({ targetType: 'Investigator', targetId: 'i1', name: 'Harvey Walters' })])

    expect(screen.getAllByText("Couldn't load this summary.")).toHaveLength(2)
  })

  it('shows skeletons while loading', () => {
    keeperInvestigatorMock.mockReturnValue({ data: undefined, isPending: true, isError: false } as never)
    const { container } = renderSummary('Investigator', 'i1', [entry({ targetType: 'Investigator', targetId: 'i1', name: 'Harvey Walters' })])

    expect(container.querySelectorAll('.animate-pulse')).toHaveLength(3)
  })
})
