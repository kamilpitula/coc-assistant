import { describe, expect, it } from 'vitest'

import type { HumanNpc } from '@/scenario-preparation/types/HumanNpc'
import type { Item } from '@/scenario-preparation/types/Item'
import type { MythosCreature } from '@/scenario-preparation/types/MythosCreature'
import type { RichTextDocument } from '@/shared/types/RichText'

import { handoutSummaryFacts, humanNpcSummaryFacts, itemSummaryFacts, mythosCreatureSummaryFacts } from './mentionSummaryFacts'

function paragraph(text: string): unknown {
  return { type: 'paragraph', version: 1, children: [{ type: 'text', version: 1, text }] }
}

function document(...blocks: unknown[]): RichTextDocument {
  return { root: { type: 'root', children: blocks } }
}

function humanNpc(overrides: Partial<HumanNpc> = {}): HumanNpc {
  return {
    id: 'n1',
    name: 'Mr. Knott',
    age: 62,
    details: { professionOrRole: null, shortDescription: 'The landlord, all smiles.', goal: null, relationshipToInvestigators: null, knowledge: null, secrets: null, behaviorCue: null },
    keeperNotes: null,
    characteristics: null,
    skills: null,
    combat: null,
    spells: null,
    ...overrides,
  }
}

function mythosCreature(overrides: Partial<MythosCreature> = {}): MythosCreature {
  return {
    id: 'm1',
    name: 'Ghoul',
    details: { creatureKind: 'Mythos', descriptionAndSensoryCues: 'A hunched figure with hooves.', origin: null, goalAndBehavior: null, signsAndTraces: null, defeatOutcome: null, specimenRangeNotes: null },
    keeperNotes: null,
    characteristics: null,
    movement: null,
    combat: null,
    defenses: null,
    skills: null,
    spells: null,
    powers: null,
    sanityLoss: null,
    ...overrides,
  }
}

function item(overrides: Partial<Item> = {}): Item {
  return {
    id: 'k1',
    name: "Walter Corbitt's diary",
    playerFacingDescription: document(paragraph('A leather diary, worn with age.')),
    keeperNotes: null,
    holder: { investigatorId: 'i1' },
    handouts: [],
    scenes: [{ scenarioId: 's1', scenarioTitle: 'The Haunting', id: 'a1', title: 'The Corbitt House', status: 'Active' }],
    ...overrides,
  }
}

describe('humanNpcSummaryFacts', () => {
  it('shows the age, the first linked Player-facing name, and the description', () => {
    expect(humanNpcSummaryFacts(humanNpc(), 'The landlord')).toEqual([
      { label: 'Age', value: '62' },
      { label: 'Player-facing name', value: 'The landlord' },
      { label: 'Description', value: 'The landlord, all smiles.', clamp: true },
    ])
  })

  it('has no Player-facing name row without a link', () => {
    expect(humanNpcSummaryFacts(humanNpc(), null).map((fact) => fact.label)).toEqual(['Age', 'Description'])
  })
})

describe('mythosCreatureSummaryFacts', () => {
  it('shows the kind, the first linked Player-facing name, and the description', () => {
    expect(mythosCreatureSummaryFacts(mythosCreature(), 'A shape in the cellar')).toEqual([
      { label: 'Creature Kind', value: 'Mythos' },
      { label: 'Player-facing name', value: 'A shape in the cellar' },
      { label: 'Description', value: 'A hunched figure with hooves.', clamp: true },
    ])
  })

  it('leaves a null kind row and no Description row when both are missing', () => {
    const bare = mythosCreature({ details: { creatureKind: null, descriptionAndSensoryCues: null, origin: null, goalAndBehavior: null, signsAndTraces: null, defeatOutcome: null, specimenRangeNotes: null } })

    expect(mythosCreatureSummaryFacts(bare, null)).toEqual([{ label: 'Creature Kind', value: null }])
  })
})

describe('itemSummaryFacts', () => {
  it('shows the holder, the played state, and the description', () => {
    expect(itemSummaryFacts(item(), 'Harvey Walters')).toEqual([
      { label: 'Held by', value: 'Harvey Walters' },
      { label: 'Played', value: 'Part of a Scene that has been played' },
      { label: 'Description', value: 'A leather diary, worn with age.', clamp: true },
    ])
  })

  it('shows "No one" while no one holds it and "Not yet" off scene', () => {
    const loose = item({ holder: null, scenes: [] })

    expect(itemSummaryFacts(loose, null)).toEqual([
      { label: 'Held by', value: 'No one' },
      { label: 'Played', value: 'Not yet' },
      { label: 'Description', value: 'A leather diary, worn with age.', clamp: true },
    ])
  })

  it('falls back to "Unnamed Investigator" for a missing holder name', () => {
    expect(itemSummaryFacts(item(), null)[0]).toEqual({ label: 'Held by', value: 'Unnamed Investigator' })
  })

  it('has no Description row when the description is empty', () => {
    const bare = item({ playerFacingDescription: document() })

    expect(itemSummaryFacts(bare, 'Harvey Walters').map((fact) => fact.label)).toEqual(['Held by', 'Played'])
  })
})

describe('handoutSummaryFacts', () => {
  it('shows the kind, visibility, owner, and Reveal count', () => {
    expect(handoutSummaryFacts({ kind: 'ReadAloud', visibility: 'PlayerFacing' }, 'This Scene', { count: 2, present: 3 })).toEqual([
      { label: 'Kind', value: 'Read-aloud' },
      { label: 'Visibility', value: 'Player-facing' },
      { label: 'Handout of', value: 'This Scene' },
      { label: 'Reveals', value: 'Revealed to 2 of 3 present' },
    ])
  })

  it('names the owning Scene title or the owning Item name', () => {
    expect(handoutSummaryFacts({ kind: 'Text', visibility: 'PlayerFacing' }, 'The Cellar (Haunting)', null)[2]).toEqual({
      label: 'Handout of',
      value: 'The Cellar (Haunting)',
    })
    expect(handoutSummaryFacts({ kind: 'Text', visibility: 'KeeperFacing' }, "Walter's ring", null)[2]).toEqual({ label: 'Handout of', value: "Walter's ring" })
  })

  it('shows "Revealed to 0 of 3 present" and no Reveals row for a null count', () => {
    expect(handoutSummaryFacts({ kind: 'ReadAloud', visibility: 'PlayerFacing' }, 'This Scene', { count: 0, present: 3 })[3]).toEqual({
      label: 'Reveals',
      value: 'Revealed to 0 of 3 present',
    })
    expect(handoutSummaryFacts({ kind: 'ReadAloud', visibility: 'PlayerFacing' }, 'This Scene', null).map((fact) => fact.label)).toEqual([
      'Kind',
      'Visibility',
      'Handout of',
    ])
  })
})
