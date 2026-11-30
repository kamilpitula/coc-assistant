import { describe, expect, it } from 'vitest'

import type { MentionTargetsData } from '@/scenario-preparation/services/mentionTargetApi'
import type { MentionMaterial } from '@/scenario-preparation/services/mentionCandidates'
import { campaignMentionCandidates, sceneMentionCandidates } from '@/scenario-preparation/services/mentionCandidates'

const names = new Map([
  ['harvey', 'Harvey Walters'],
  ['lucy', 'Lucy Ward'],
])

const knott = {
  id: 'l1',
  nonPlayerEntity: { id: 'n1', type: 'HumanNpc', name: 'Mr. Knott' },
  playerFacingName: 'The landlord',
  playerFacingDescription: null,
} as const

const diary = {
  id: 'l2',
  item: { id: 'k1', name: "Walter Corbitt's diary", holder: { investigatorId: 'harvey' }, handouts: [] },
}

const door = { id: 'h1', kind: 'ReadAloud', visibility: 'PlayerFacing', title: 'The front door' } as const

function material(overrides: Partial<MentionMaterial> = {}): MentionMaterial {
  return {
    sceneId: 's1',
    status: 'Prepared',
    investigatorsPresent: [],
    nonPlayerEntityLinks: [],
    itemLinks: [],
    handouts: [],
    ...overrides,
  }
}

describe('sceneMentionCandidates', () => {
  it('offers the Approved Investigators while the Scene is Prepared', () => {
    const rows = sceneMentionCandidates(material(), names)

    expect(rows.map((row) => [row.targetType, row.name, row.detail])).toEqual([
      ['Investigator', 'Harvey Walters', 'Approved Investigator'],
      ['Investigator', 'Lucy Ward', 'Approved Investigator'],
    ])
  })

  it('offers the Investigators present for an Active Scene, and never a Submitted Investigator', () => {
    const rows = sceneMentionCandidates(
      material({ status: 'Active', investigatorsPresent: ['lucy', 'submitted', 'missing'] }),
      names,
    )

    expect(rows.map((row) => [row.targetType, row.name, row.detail])).toEqual([
      ['Investigator', 'Lucy Ward', 'Investigator present'],
    ])
  })

  it('lists a profile linked twice once, with its type as the detail', () => {
    const rows = sceneMentionCandidates(material({ nonPlayerEntityLinks: [{ ...knott }, { ...knott, id: 'l2' }] }), new Map())

    expect(rows.map((row) => [row.targetType, row.name, row.detail])).toEqual([['HumanNpc', 'Mr. Knott', 'Human NPC']])
  })

  it('names the holder on an Item and includes linked Items Handouts with their owner', () => {
    const diaryPage = { id: 'h9', kind: 'Text', visibility: 'PlayerFacing', title: 'Diary page' } as const
    const rows = sceneMentionCandidates(
      material({
        itemLinks: [{ ...diary, item: { ...diary.item, handouts: [diaryPage] } }],
        handouts: [{ ...door }],
      }),
      names,
    )

    expect(rows.map((row) => [row.targetType, row.name, row.detail])).toEqual([
      ['Investigator', 'Harvey Walters', 'Approved Investigator'],
      ['Investigator', 'Lucy Ward', 'Approved Investigator'],
      ['Item', "Walter Corbitt's diary", 'Item, held by Harvey Walters'],
      ['Handout', 'Diary page', "Handout of Walter Corbitt's diary"],
      ['Handout', 'The front door', 'Handout of this Scene'],
    ])
    const page = rows.find((row) => row.targetId === 'h9')!
    expect([page.ownerType, page.ownerId]).toEqual(['Item', 'k1'])
    const front = rows.find((row) => row.targetId === 'h1')!
    expect([front.ownerType, front.ownerId]).toEqual(['Scene', 's1'])
  })

  it('orders groups as Investigators, Non-Player Entities, Items, and Handouts, sorted by name within each', () => {
    const rows = sceneMentionCandidates(
      material({
        nonPlayerEntityLinks: [
          { ...knott, id: 'l9', nonPlayerEntity: { id: 'n9', type: 'MythosCreature', name: 'Ghoul' } },
          { ...knott },
        ],
        itemLinks: [{ ...diary }],
        handouts: [{ ...door }],
      }),
      names,
    )

    expect(rows.map((row) => row.name)).toEqual([
      'Harvey Walters',
      'Lucy Ward',
      'Ghoul',
      'Mr. Knott',
      "Walter Corbitt's diary",
      'The front door',
    ])
  })

  it('is empty for a Scene with no material', () => {
    expect(sceneMentionCandidates(material(), new Map())).toEqual([])
  })

  it('marks each row with its group and subheading', () => {
    const rows = sceneMentionCandidates(
      material({
        nonPlayerEntityLinks: [{ ...knott }],
        itemLinks: [{ ...diary }],
        handouts: [{ ...door }],
      }),
      names,
    )

    expect(rows.map((row) => [row.group, row.subheading, row.name])).toEqual([
      ['scene', 'Investigators', 'Harvey Walters'],
      ['scene', 'Investigators', 'Lucy Ward'],
      ['scene', 'Non-Player Entities', 'Mr. Knott'],
      ['scene', 'Items', "Walter Corbitt's diary"],
      ['scene', 'Handouts', 'The front door'],
    ])
  })
})

const targets: MentionTargetsData = {
  investigators: [
    { id: 'harvey', name: 'Harvey Walters' },
    { id: 'lucy', name: 'Lucy Ward' },
  ],
  nonPlayerEntities: [{ id: 'g1', type: 'MythosCreature', name: 'Ghoul' }],
  items: [
    { id: 'k1', name: "Walter Corbitt's diary", holder: { investigatorId: 'harvey' } },
    { id: 'k2', name: "Walter's ring", holder: null },
  ],
  handouts: [
    { id: 'h2', title: 'Engraving', kind: 'Text', visibility: 'PlayerFacing', owner: { type: 'Item', id: 'k2', title: "Walter's ring", scenarioTitle: null } },
    { id: 'h1', title: 'The front door', kind: 'ReadAloud', visibility: 'PlayerFacing', owner: { type: 'Scene', id: 's1', title: 'The Corbitt House', scenarioTitle: 'The Haunting' } },
  ],
}

describe('campaignMentionCandidates', () => {
  it('drops every target this Scene already lists', () => {
    const scene = sceneMentionCandidates(
      material({
        status: 'Active',
        investigatorsPresent: ['harvey'],
        nonPlayerEntityLinks: [],
        itemLinks: [{ ...diary }],
        handouts: [],
      }),
      names,
    )

    const rows = campaignMentionCandidates(targets, scene)

    expect(rows.map((row) => row.name)).not.toContain('Harvey Walters')
    expect(rows.map((row) => row.name)).not.toContain("Walter Corbitt's diary")
    expect(rows.map((row) => row.name)).toContain('Lucy Ward')
  })

  it('lists no Rest Investigators for a Prepared Scene, and the non-present Approved ones for an Active Scene', () => {
    const prepared = sceneMentionCandidates(material(), names)
    const active = sceneMentionCandidates(material({ status: 'Active', investigatorsPresent: ['harvey'] }), names)

    expect(campaignMentionCandidates(targets, prepared).filter((row) => row.targetType === 'Investigator')).toEqual([])
    expect(
      campaignMentionCandidates(targets, active)
        .filter((row) => row.targetType === 'Investigator')
        .map((row) => [row.name, row.detail]),
    ).toEqual([['Lucy Ward', 'Approved Investigator']])
  })

  it('orders types as Investigators, Non-Player Entities, Items, then Handouts grouped by owner with Scene owners first', () => {
    const rows = campaignMentionCandidates(targets, [])

    expect(rows.map((row) => [row.group, row.subheading, row.name])).toEqual([
      ['campaign', 'Investigators', 'Harvey Walters'],
      ['campaign', 'Investigators', 'Lucy Ward'],
      ['campaign', 'Non-Player Entities', 'Ghoul'],
      ['campaign', 'Items', "Walter Corbitt's diary"],
      ['campaign', 'Items', "Walter's ring"],
      ['campaign', 'Handouts of The Corbitt House', 'The front door'],
      ['campaign', "Handouts of Walter's ring", 'Engraving'],
    ])
    expect(rows.find((row) => row.targetId === 'k1')?.detail).toBe('Item, held by Harvey Walters')
    expect(rows.find((row) => row.targetId === 'h1')?.detail).toBe('Handout of The Corbitt House')
    expect(rows.find((row) => row.targetId === 'h2')?.detail).toBe("Handout of Walter's ring")
  })

  it('adds the Scenario title only when a Scene title is shared', () => {
    const shared: MentionTargetsData = {
      ...targets,
      nonPlayerEntities: [],
      items: [],
      handouts: [
        { id: 'h1', title: 'Report', kind: 'Text', visibility: 'PlayerFacing', owner: { type: 'Scene', id: 's1', title: 'The Cellar', scenarioTitle: 'The Haunting' } },
        { id: 'h2', title: 'Ledger', kind: 'Text', visibility: 'PlayerFacing', owner: { type: 'Scene', id: 's2', title: 'The Cellar', scenarioTitle: 'The Dunwich Horror' } },
        { id: 'h3', title: 'Map', kind: 'Text', visibility: 'PlayerFacing', owner: { type: 'Scene', id: 's3', title: 'The Attic', scenarioTitle: 'The Haunting' } },
      ],
    }

    const rows = campaignMentionCandidates(shared, []).filter((row) => row.targetType === 'Handout')

    expect(rows.map((row) => row.subheading)).toEqual([
      'Handouts of The Attic',
      'Handouts of The Cellar (The Dunwich Horror)',
      'Handouts of The Cellar (The Haunting)',
    ])
  })

  it('adds no Scenario title when one Scene owner holds two Handouts', () => {
    const single: MentionTargetsData = {
      ...targets,
      nonPlayerEntities: [],
      items: [],
      handouts: [
        { id: 'h1', title: 'Report', kind: 'Text', visibility: 'PlayerFacing', owner: { type: 'Scene', id: 's1', title: 'The Cellar', scenarioTitle: 'The Haunting' } },
        { id: 'h2', title: 'Ledger', kind: 'Text', visibility: 'PlayerFacing', owner: { type: 'Scene', id: 's1', title: 'The Cellar', scenarioTitle: 'The Haunting' } },
      ],
    }

    const rows = campaignMentionCandidates(single, []).filter((row) => row.targetType === 'Handout')

    expect(rows.map((row) => [row.subheading, row.detail])).toEqual([
      ['Handouts of The Cellar', 'Handout of The Cellar'],
      ['Handouts of The Cellar', 'Handout of The Cellar'],
    ])
  })

  it('names an Item holder the Campaign knows, and leaves an unknown holder unnamed', () => {
    const held: MentionTargetsData = {
      investigators: [{ id: 'harvey', name: 'Harvey Walters' }],
      nonPlayerEntities: [],
      items: [
        { id: 'k1', name: 'Held diary', holder: { investigatorId: 'harvey' } },
        { id: 'k2', name: 'Strange ring', holder: { investigatorId: 'gone' } },
      ],
      handouts: [],
    }

    const rows = campaignMentionCandidates(held, []).filter((row) => row.targetType === 'Item')

    expect(rows.map((row) => row.detail)).toEqual(['Item, held by Harvey Walters', 'Item'])
  })
})
