import type { MentionNameEntry } from '@/shared/components/mention-chip/mention-names-context'
import type { MentionOwnerType, MentionTargetType } from '@/shared/components/mention-menu/mention-candidate'
import type { Origin } from '@/shared/components/back-link/backLinkOrigin'

/** The target a Mention chip points at: the node's stored identity, with the owner for a Handout. */
export interface MentionTarget {
  targetType: MentionTargetType
  targetId: string
  ownerType: MentionOwnerType | null
  ownerId: string | null
}

/** A Mention target's page as router link options (specs/mentions/spec.md, Click). Only pages that accept an origin carry a search. */
export type MentionPageLink =
  | { to: '/campaigns/$campaignId/investigators/$investigatorId'; params: { campaignId: string; investigatorId: string } }
  | {
      to: '/campaigns/$campaignId/human-npcs/$humanNpcId'
      params: { campaignId: string; humanNpcId: string }
      search?: { from: Origin }
    }
  | {
      to: '/campaigns/$campaignId/mythos-creatures/$mythosCreatureId'
      params: { campaignId: string; mythosCreatureId: string }
      search?: { from: Origin }
    }
  | { to: '/campaigns/$campaignId/items/$itemId'; params: { campaignId: string; itemId: string }; search?: { from: Origin } }
  | {
      to: '/campaigns/$campaignId/scenarios/$scenarioId/scenes/$sceneId/handouts/$handoutId'
      params: { campaignId: string; scenarioId: string; sceneId: string; handoutId: string }
      search?: { from: Origin }
    }
  | {
      to: '/campaigns/$campaignId/items/$itemId/handouts/$handoutId'
      params: { campaignId: string; itemId: string; handoutId: string }
    }

/**
 * The Mention target's page, or null when the chip is no link: the read has no entry yet, the target is removed, or a
 * Scene Handout has no resolved Scenario (specs/mentions/ux.md section 6). The Investigator and Item Handout pages take
 * no origin (PBI-MEN-003 design record D2).
 */
export function mentionPageOf(
  campaignId: string,
  target: MentionTarget,
  entry: MentionNameEntry | undefined,
  from?: Origin,
): MentionPageLink | null {
  if (entry === undefined || entry.name === null) {
    return null
  }
  const origin: { search?: { from: Origin } } = from === undefined ? {} : { search: { from } }
  switch (target.targetType) {
    case 'Investigator':
      return { to: '/campaigns/$campaignId/investigators/$investigatorId', params: { campaignId, investigatorId: target.targetId } }
    case 'HumanNpc':
      return { to: '/campaigns/$campaignId/human-npcs/$humanNpcId', params: { campaignId, humanNpcId: target.targetId }, ...origin }
    case 'MythosCreature':
      return {
        to: '/campaigns/$campaignId/mythos-creatures/$mythosCreatureId',
        params: { campaignId, mythosCreatureId: target.targetId },
        ...origin,
      }
    case 'Item':
      return { to: '/campaigns/$campaignId/items/$itemId', params: { campaignId, itemId: target.targetId }, ...origin }
    case 'Handout':
      return handoutPageOf(campaignId, target, entry, origin)
  }
}

/** A Handout's page by its owner: the Scene page needs the resolved Scenario; the Item page takes no origin. */
function handoutPageOf(
  campaignId: string,
  target: MentionTarget,
  entry: MentionNameEntry,
  origin: { search?: { from: Origin } },
): MentionPageLink | null {
  if (target.ownerType === 'Scene') {
    if (target.ownerId === null || entry.ownerScenarioId === null) {
      return null
    }
    return {
      to: '/campaigns/$campaignId/scenarios/$scenarioId/scenes/$sceneId/handouts/$handoutId',
      params: { campaignId, scenarioId: entry.ownerScenarioId, sceneId: target.ownerId, handoutId: target.targetId },
      ...origin,
    }
  }
  if (target.ownerType === 'Item' && target.ownerId !== null) {
    return {
      to: '/campaigns/$campaignId/items/$itemId/handouts/$handoutId',
      params: { campaignId, itemId: target.ownerId, handoutId: target.targetId },
    }
  }
  return null
}

/**
 * Only an unmodified primary click opens a panel; Ctrl, Cmd, Shift, Alt, and other buttons are left to the browser, so
 * the href (always the page) opens (specs/mentions/ux.md section 6). Enter on a focused link is a plain click natively.
 */
export function isPlainClick(event: Pick<MouseEvent, 'button' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>): boolean {
  return event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey
}
