import { describe, expect, it } from 'vitest'

import type { SceneMentionMaterial } from '@/scenario-preparation/components/keeper-notes-section/keeper-notes-section'
import { mentionPanelOf } from '@/scene-play/services/mentionPanel'
import type { MentionTarget } from '@/shared/components/mention-chip/mentionPage'

const material: SceneMentionMaterial = {
  status: 'Active',
  investigatorsPresent: ['harvey'],
  nonPlayerEntityLinks: [
    {
      id: 'l1',
      nonPlayerEntity: { id: 'n1', type: 'HumanNpc', name: 'Mr. Knott' },
      playerFacingName: 'The landlord',
      playerFacingDescription: null,
    },
    {
      id: 'l2',
      nonPlayerEntity: { id: 'n1', type: 'MythosCreature', name: 'A shape' },
      playerFacingName: 'The shape',
      playerFacingDescription: null,
    },
    {
      id: 'l3',
      nonPlayerEntity: { id: 'n1', type: 'HumanNpc', name: 'Mr. Knott' },
      playerFacingName: 'The landlord again',
      playerFacingDescription: null,
    },
  ],
  itemLinks: [
    { id: 'i1', item: { id: 'k1', name: "Walter Corbitt's diary", holder: null, handouts: [{ id: 'h9', kind: 'Text', visibility: 'PlayerFacing', title: 'Diary page' }] } },
  ],
  handouts: [{ id: 'h1', kind: 'ReadAloud', visibility: 'PlayerFacing', title: 'The front door' }],
  keeperNotesMentions: [],
}

const target = (overrides: Partial<MentionTarget>): MentionTarget => ({ targetType: 'Investigator', targetId: 'harvey', ownerType: null, ownerId: null, ...overrides })

describe('mentionPanelOf', () => {
  it('opens the Clues panel for an Investigator present', () => {
    expect(mentionPanelOf(target({}), material)).toEqual({ type: 'clues', investigatorId: 'harvey' })
  })

  it('opens no panel for an Approved Investigator who is not present', () => {
    expect(mentionPanelOf(target({ targetId: 'lucy' }), material)).toBeNull()
  })

  it('opens the entity panel with the link for a linked Non-Player Entity', () => {
    expect(mentionPanelOf(target({ targetType: 'HumanNpc', targetId: 'n1' }), material)).toEqual({ type: 'entity', linkId: 'l1' })
  })

  it('opens the first link in order when a profile is linked twice', () => {
    expect(mentionPanelOf(target({ targetType: 'HumanNpc', targetId: 'n1' }), material)).toEqual({ type: 'entity', linkId: 'l1' })
  })

  it('tells apart a Human NPC and a Mythos Creature with the same id', () => {
    expect(mentionPanelOf(target({ targetType: 'MythosCreature', targetId: 'n1' }), material)).toEqual({ type: 'entity', linkId: 'l2' })
  })

  it('opens no panel for a Non-Player Entity this Scene does not link', () => {
    expect(mentionPanelOf(target({ targetType: 'HumanNpc', targetId: 'unknown' }), material)).toBeNull()
  })

  it('opens the Item panel for a linked Item', () => {
    expect(mentionPanelOf(target({ targetType: 'Item', targetId: 'k1' }), material)).toEqual({ type: 'item', itemId: 'k1' })
  })

  it('opens no panel for an Item this Scene does not link', () => {
    expect(mentionPanelOf(target({ targetType: 'Item', targetId: 'ring' }), material)).toBeNull()
  })

  it('opens the Handout panel for a Handout of this Scene', () => {
    expect(mentionPanelOf(target({ targetType: 'Handout', targetId: 'h1', ownerType: 'Scene', ownerId: 's1' }), material)).toEqual({
      type: 'handout',
      handoutId: 'h1',
    })
  })

  it('opens the Handout panel for a Handout of a linked Item', () => {
    expect(mentionPanelOf(target({ targetType: 'Handout', targetId: 'h9', ownerType: 'Item', ownerId: 'k1' }), material)).toEqual({
      type: 'handout',
      handoutId: 'h9',
    })
  })

  it('opens no panel for a Handout of another Scene or an unlinked Item', () => {
    expect(mentionPanelOf(target({ targetType: 'Handout', targetId: 'foreign', ownerType: 'Scene', ownerId: 's9' }), material)).toBeNull()
    expect(mentionPanelOf(target({ targetType: 'Handout', targetId: 'h9', ownerType: 'Item', ownerId: 'ring' }), material)).toBeNull()
  })
})
