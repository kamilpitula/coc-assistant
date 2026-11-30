import type { MentionCandidate } from '@/shared/components/mention-menu/mention-candidate'
import type { NonPlayerEntityLink, SceneStatus } from '@/scenario-preparation/types/Scene'
import type { ItemLink } from '@/scenario-preparation/types/Item'
import type { HandoutSummary } from '@/scenario-preparation/types/Handout'
import type { MentionTargetsData } from '@/scenario-preparation/services/mentionTargetApi'

/** This Scene's material for the Mention menu: its links, its Handouts, and its Investigators (specs/mentions/spec.md, Suggestions). */
export interface MentionMaterial {
  sceneId: string
  status: SceneStatus
  investigatorsPresent: string[]
  nonPlayerEntityLinks: NonPlayerEntityLink[]
  itemLinks: ItemLink[]
  handouts: HandoutSummary[]
}

function groupOrder(targetType: MentionCandidate['targetType']): number {
  switch (targetType) {
    case 'Investigator':
      return 0
    case 'HumanNpc':
    case 'MythosCreature':
      return 1
    case 'Item':
      return 2
    case 'Handout':
      return 3
  }
}

function investigatorRows(status: SceneStatus, investigatorsPresent: string[], names: ReadonlyMap<string, string>): MentionCandidate[] {
  const ids = status === 'Prepared' ? [...names.keys()] : investigatorsPresent
  const detail = status === 'Prepared' ? 'Approved Investigator' : 'Investigator present'
  return ids.flatMap((id) => {
    const name = names.get(id)
    return name === undefined
      ? []
      : [{ key: `Investigator:${id}`, targetType: 'Investigator', targetId: id, name, detail, ownerType: null, ownerId: null, group: 'scene', subheading: 'Investigators' } as const]
  })
}

function entityRows(links: NonPlayerEntityLink[]): MentionCandidate[] {
  const seen = new Set<string>()
  return links.flatMap((link) => {
    const key = `${link.nonPlayerEntity.type}:${link.nonPlayerEntity.id}`
    if (seen.has(key)) {
      return []
    }
    seen.add(key)
    return [
      {
        key,
        targetType: link.nonPlayerEntity.type,
        targetId: link.nonPlayerEntity.id,
        name: link.nonPlayerEntity.name,
        detail: link.nonPlayerEntity.type === 'HumanNpc' ? 'Human NPC' : 'Mythos Creature',
        ownerType: null,
        ownerId: null,
        group: 'scene',
        subheading: 'Non-Player Entities',
      } as const,
    ]
  })
}

function itemRows(itemLinks: ItemLink[], names: ReadonlyMap<string, string>): MentionCandidate[] {
  return itemLinks.flatMap((link) => {
    const holder = link.item.holder === null ? undefined : names.get(link.item.holder.investigatorId)
    return [
      {
        key: `Item:${link.item.id}`,
        targetType: 'Item',
        targetId: link.item.id,
        name: link.item.name,
        detail: holder === undefined ? 'Item' : `Item, held by ${holder}`,
        ownerType: null,
        ownerId: null,
        group: 'scene',
        subheading: 'Items',
      } as const,
    ]
  })
}

function handoutRows(sceneId: string, handouts: HandoutSummary[], links: ItemLink[]): MentionCandidate[] {
  const seen = new Set<string>()
  const sceneHandouts = handouts.flatMap((handout) => {
    if (seen.has(handout.id)) {
      return []
    }
    seen.add(handout.id)
    return [
      {
        key: `Handout:${handout.id}`,
        targetType: 'Handout',
        targetId: handout.id,
        name: handout.title,
        detail: 'Handout of this Scene',
        ownerType: 'Scene',
        ownerId: sceneId,
        group: 'scene',
        subheading: 'Handouts',
      } as const,
    ]
  })
  const linked = links.flatMap((link) =>
    link.item.handouts.flatMap((handout) => {
      if (seen.has(handout.id)) {
        return []
      }
      seen.add(handout.id)
      return [
        {
          key: `Handout:${handout.id}`,
          targetType: 'Handout',
          targetId: handout.id,
          name: handout.title,
          detail: `Handout of ${link.item.name}`,
          ownerType: 'Item',
          ownerId: link.item.id,
          group: 'scene',
          subheading: 'Handouts',
        } as const,
      ]
    }),
  )
  return [...sceneHandouts, ...linked]
}

/**
 * This Scene's Mention candidates in menu order: Investigators, Non-Player Entities, Items, and Handouts, each sorted
 * by name (specs/mentions/ux.md section 4.2). A Prepared Scene offers its Campaign's Approved Investigators; an Active
 * or Finished Scene offers the Investigators present.
 */
export function sceneMentionCandidates(material: MentionMaterial, investigatorNames: ReadonlyMap<string, string>): MentionCandidate[] {
  const seen = new Set<string>()
  const rows = [
    ...investigatorRows(material.status, material.investigatorsPresent, investigatorNames),
    ...entityRows(material.nonPlayerEntityLinks),
    ...itemRows(material.itemLinks, investigatorNames),
    ...handoutRows(material.sceneId, material.handouts, material.itemLinks),
  ].filter((row) => {
    if (seen.has(row.key)) {
      return false
    }
    seen.add(row.key)
    return true
  })
  return rows.sort(
    (left, right) => groupOrder(left.targetType) - groupOrder(right.targetType) || left.name.localeCompare(right.name),
  )
}

/** A Handout owner in the rest of the Campaign: its subheading, with Scene owners before Item owners. */
interface CampaignHandoutOwner {
  ownerType: 'Scene' | 'Item'
  ownerId: string
  /** The subheading, with the Scenario title when the Scene title is shared (specs/mentions/ux.md section 4.2). */
  subheading: string
  /** The owner named in each row's detail line. */
  detailOwner: string
}

/** The distinct Scene owner ids per Scene title, so the suffix is added only when 2+ owners share a title. */
function sceneTitleOwnerIds(handouts: MentionTargetsData['handouts']): Map<string, Set<string>> {
  const ownerIdsByTitle = new Map<string, Set<string>>()
  for (const handout of handouts) {
    if (handout.owner.type === 'Scene') {
      const ownerIds = ownerIdsByTitle.get(handout.owner.title) ?? new Set<string>()
      ownerIds.add(handout.owner.id)
      ownerIdsByTitle.set(handout.owner.title, ownerIds)
    }
  }
  return ownerIdsByTitle
}

function campaignHandoutOwners(handouts: MentionTargetsData['handouts']): CampaignHandoutOwner[] {
  const ownerIdsByTitle = sceneTitleOwnerIds(handouts)
  const seen = new Map<string, CampaignHandoutOwner>()
  for (const handout of handouts) {
    const key = `${handout.owner.type}:${handout.owner.id}`
    if (seen.has(key)) {
      continue
    }
    const ambiguous = handout.owner.type === 'Scene' && (ownerIdsByTitle.get(handout.owner.title)?.size ?? 0) > 1
    const detailOwner = ambiguous && handout.owner.scenarioTitle !== null ? `${handout.owner.title} (${handout.owner.scenarioTitle})` : handout.owner.title
    seen.set(key, {
      ownerType: handout.owner.type,
      ownerId: handout.owner.id,
      subheading: `Handouts of ${detailOwner}`,
      detailOwner,
    })
  }
  return [...seen.values()].sort(
    (left, right) =>
      (left.ownerType === 'Scene' ? 0 : 1) - (right.ownerType === 'Scene' ? 0 : 1) ||
      left.subheading.localeCompare(right.subheading),
  )
}

/**
 * The rest of the Campaign's Mention candidates in menu order: the Approved Investigators, Non-Player Entities, Items,
 * and Handouts that this Scene does not already list, with Handouts grouped by owner (specs/mentions/ux.md section 4.2).
 * Every list arrives ordered by name or title, then id, and stays so. On a Prepared Scene there are no Rest
 * Investigators, because this Scene already lists every Approved Investigator; on an Active or Finished Scene the Rest
 * lists the Approved Investigators who are not present.
 */
export function campaignMentionCandidates(targets: MentionTargetsData, sceneCandidates: MentionCandidate[]): MentionCandidate[] {
  const sceneKeys = new Set(sceneCandidates.map((candidate) => candidate.key))
  const investigatorNames = new Map(targets.investigators.map((investigator) => [investigator.id, investigator.name]))
  const investigators = targets.investigators.flatMap((investigator) => {
    const key = `Investigator:${investigator.id}`
    return sceneKeys.has(key)
      ? []
      : [
          {
            key,
            targetType: 'Investigator',
            targetId: investigator.id,
            name: investigator.name,
            detail: 'Approved Investigator',
            ownerType: null,
            ownerId: null,
            group: 'campaign',
            subheading: 'Investigators',
          } as const,
        ]
  })
  const entities = targets.nonPlayerEntities.flatMap((entity) => {
    const key = `${entity.type}:${entity.id}`
    return sceneKeys.has(key)
      ? []
      : [
          {
            key,
            targetType: entity.type,
            targetId: entity.id,
            name: entity.name,
            detail: entity.type === 'HumanNpc' ? 'Human NPC' : 'Mythos Creature',
            ownerType: null,
            ownerId: null,
            group: 'campaign',
            subheading: 'Non-Player Entities',
          } as const,
        ]
  })
  const items = targets.items.flatMap((item) => {
    const key = `Item:${item.id}`
    if (sceneKeys.has(key)) {
      return []
    }
    const holder = item.holder === null ? undefined : investigatorNames.get(item.holder.investigatorId)
    return [
      {
        key,
        targetType: 'Item',
        targetId: item.id,
        name: item.name,
        detail: holder === undefined ? 'Item' : `Item, held by ${holder}`,
        ownerType: null,
        ownerId: null,
        group: 'campaign',
        subheading: 'Items',
      } as const,
    ]
  })
  const owners = campaignHandoutOwners(targets.handouts)
  const handouts = owners.flatMap((owner) =>
    targets.handouts.flatMap((handout) => {
      if (handout.owner.type !== owner.ownerType || handout.owner.id !== owner.ownerId || sceneKeys.has(`Handout:${handout.id}`)) {
        return []
      }
      return [
        {
          key: `Handout:${handout.id}`,
          targetType: 'Handout',
          targetId: handout.id,
          name: handout.title,
          detail: `Handout of ${owner.detailOwner}`,
          ownerType: owner.ownerType,
          ownerId: owner.ownerId,
          group: 'campaign',
          subheading: owner.subheading,
        } as const,
      ]
    }),
  )
  return [...investigators, ...entities, ...items, ...handouts]
}
