import { describe, expect, it } from 'vitest'

import type { MentionNameEntry } from '@/shared/components/mention-chip/mention-names-context'
import { isPlainClick, mentionPageOf, type MentionTarget } from '@/shared/components/mention-chip/mentionPage'

const entry = (overrides: Partial<MentionNameEntry> = {}): MentionNameEntry => ({
  targetType: 'HumanNpc',
  targetId: 'n1',
  ownerType: null,
  ownerId: null,
  ownerScenarioId: null,
  name: 'Mr. Knott',
  revealedToPresentCount: null,
  ...overrides,
})

const target = (overrides: Partial<MentionTarget> = {}): MentionTarget => ({
  targetType: 'HumanNpc',
  targetId: 'n1',
  ownerType: null,
  ownerId: null,
  ...overrides,
})

function click(overrides: Partial<Pick<MouseEvent, 'button' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>> = {}): React.MouseEvent {
  return { button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...overrides } as React.MouseEvent
}

describe('mentionPageOf', () => {
  it('builds the Investigator page without an origin', () => {
    expect(mentionPageOf('c1', target({ targetType: 'Investigator', targetId: 'harvey' }), entry(), 'active-scene')).toEqual({
      to: '/campaigns/$campaignId/investigators/$investigatorId',
      params: { campaignId: 'c1', investigatorId: 'harvey' },
    })
  })

  it('builds the Human NPC page with the origin when given', () => {
    expect(mentionPageOf('c1', target(), entry(), 'active-scene')).toEqual({
      to: '/campaigns/$campaignId/human-npcs/$humanNpcId',
      params: { campaignId: 'c1', humanNpcId: 'n1' },
      search: { from: 'active-scene' },
    })
  })

  it('builds the Mythos Creature page with the origin when given', () => {
    expect(
      mentionPageOf('c1', target({ targetType: 'MythosCreature', targetId: 'g1' }), entry({ targetType: 'MythosCreature', targetId: 'g1' }), 'active-scene'),
    ).toEqual({
      to: '/campaigns/$campaignId/mythos-creatures/$mythosCreatureId',
      params: { campaignId: 'c1', mythosCreatureId: 'g1' },
      search: { from: 'active-scene' },
    })
  })

  it('builds the Item page with the origin when given', () => {
    expect(
      mentionPageOf('c1', target({ targetType: 'Item', targetId: 'k1' }), entry({ targetType: 'Item', targetId: 'k1' }), 'active-scene'),
    ).toEqual({
      to: '/campaigns/$campaignId/items/$itemId',
      params: { campaignId: 'c1', itemId: 'k1' },
      search: { from: 'active-scene' },
    })
  })

  it('builds the Scene Handout page with the origin when the read resolved its Scenario', () => {
    expect(
      mentionPageOf(
        'c1',
        target({ targetType: 'Handout', targetId: 'h1', ownerType: 'Scene', ownerId: 's1' }),
        entry({ targetType: 'Handout', targetId: 'h1', ownerType: 'Scene', ownerId: 's1', ownerScenarioId: 'sc1', name: 'The front door' }),
        'active-scene',
      ),
    ).toEqual({
      to: '/campaigns/$campaignId/scenarios/$scenarioId/scenes/$sceneId/handouts/$handoutId',
      params: { campaignId: 'c1', scenarioId: 'sc1', sceneId: 's1', handoutId: 'h1' },
      search: { from: 'active-scene' },
    })
  })

  it('builds the Item Handout page without an origin', () => {
    expect(
      mentionPageOf(
        'c1',
        target({ targetType: 'Handout', targetId: 'h9', ownerType: 'Item', ownerId: 'k1' }),
        entry({ targetType: 'Handout', targetId: 'h9', ownerType: 'Item', ownerId: 'k1', name: 'Diary page' }),
        'active-scene',
      ),
    ).toEqual({
      to: '/campaigns/$campaignId/items/$itemId/handouts/$handoutId',
      params: { campaignId: 'c1', itemId: 'k1', handoutId: 'h9' },
    })
  })

  it('omits the origin search when no origin is given', () => {
    expect(mentionPageOf('c1', target(), entry())).toEqual({
      to: '/campaigns/$campaignId/human-npcs/$humanNpcId',
      params: { campaignId: 'c1', humanNpcId: 'n1' },
    })
  })

  it('returns null for a Removed target', () => {
    expect(mentionPageOf('c1', target(), entry({ name: null }), 'active-scene')).toBeNull()
  })

  it('returns null when the read has no entry yet', () => {
    expect(mentionPageOf('c1', target(), undefined, 'active-scene')).toBeNull()
  })

  it('returns null for a Scene Handout without a resolved Scenario', () => {
    expect(
      mentionPageOf(
        'c1',
        target({ targetType: 'Handout', targetId: 'h1', ownerType: 'Scene', ownerId: 's1' }),
        entry({ targetType: 'Handout', targetId: 'h1', ownerType: 'Scene', ownerId: 's1', ownerScenarioId: null, name: 'The front door' }),
        'active-scene',
      ),
    ).toBeNull()
  })
})

describe('isPlainClick', () => {
  it('is true only for an unmodified primary click', () => {
    expect(isPlainClick(click())).toBe(true)
  })

  it('is false for modified clicks and other buttons', () => {
    expect(isPlainClick(click({ ctrlKey: true }))).toBe(false)
    expect(isPlainClick(click({ metaKey: true }))).toBe(false)
    expect(isPlainClick(click({ shiftKey: true }))).toBe(false)
    expect(isPlainClick(click({ altKey: true }))).toBe(false)
    expect(isPlainClick(click({ button: 1 }))).toBe(false)
  })
})
