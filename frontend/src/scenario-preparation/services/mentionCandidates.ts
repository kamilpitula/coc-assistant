import type { MentionCandidate } from '@/shared/components/mention-menu/mention-candidate'
import type { NonPlayerEntityLink, SceneStatus } from '@/scenario-preparation/types/Scene'
import type { ItemLink } from '@/scenario-preparation/types/Item'
import type { HandoutSummary } from '@/scenario-preparation/types/Handout'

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
    return name === undefined ? [] : [{ key: `Investigator:${id}`, targetType: 'Investigator', targetId: id, name, detail, ownerType: null, ownerId: null }]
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
      },
    ]
  })
}

function itemRows(links: ItemLink[], names: ReadonlyMap<string, string>): MentionCandidate[] {
  const seen = new Set<string>()
  return links.flatMap((link) => {
    if (seen.has(link.item.id)) {
      return []
    }
    seen.add(link.item.id)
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
      },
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
  const rows = [
    ...investigatorRows(material.status, material.investigatorsPresent, investigatorNames),
    ...entityRows(material.nonPlayerEntityLinks),
    ...itemRows(material.itemLinks, investigatorNames),
    ...handoutRows(material.sceneId, material.handouts, material.itemLinks),
  ]
  return rows.sort(
    (left, right) => groupOrder(left.targetType) - groupOrder(right.targetType) || left.name.localeCompare(right.name),
  )
}
