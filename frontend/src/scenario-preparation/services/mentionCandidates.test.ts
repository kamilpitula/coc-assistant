import { describe, expect, it } from 'vitest'

import type { MentionMaterial } from '@/scenario-preparation/services/mentionCandidates'
import { sceneMentionCandidates } from '@/scenario-preparation/services/mentionCandidates'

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
})
