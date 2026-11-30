import { UNNAMED_INVESTIGATOR } from '@/campaign-play/services/rosterRows'
import { HANDOUT_KIND_LABELS, HANDOUT_VISIBILITY_LABELS, type HandoutKind, type HandoutVisibility } from '@/scenario-preparation/types/Handout'
import type { HumanNpc } from '@/scenario-preparation/types/HumanNpc'
import type { Item } from '@/scenario-preparation/types/Item'
import type { MythosCreature } from '@/scenario-preparation/types/MythosCreature'
import type { SummaryFact } from '@/shared/components/mention-chip/mentionSummaryText'
import { richTextPlainText } from '@/shared/services/richText'

import { hasBeenPlayed } from './itemInPlay'

/**
 * The Human NPC rows of a Mention summary (specs/mentions/ux.md section 7.4): the age, the first link's Player-facing
 * name (only when this Scene links it, when `playerFacingName` is given), and the short description. No Description
 * row when the description is empty.
 */
export function humanNpcSummaryFacts(npc: HumanNpc, playerFacingName: string | null): SummaryFact[] {
  return [
    { label: 'Age', value: npc.age === null ? null : String(npc.age) },
    ...(playerFacingName === null ? [] : [{ label: 'Player-facing name', value: playerFacingName }]),
    ...(npc.details.shortDescription === null || npc.details.shortDescription === '' ? [] : [{ label: 'Description', value: npc.details.shortDescription, clamp: true }]),
  ]
}

/**
 * The Mythos Creature rows of a Mention summary (specs/mentions/ux.md section 7.4): the Creature Kind, the first
 * link's Player-facing name (only when this Scene links it), and the description with its sensory cues. No
 * Description row when the description is empty.
 */
export function mythosCreatureSummaryFacts(creature: MythosCreature, playerFacingName: string | null): SummaryFact[] {
  return [
    { label: 'Creature Kind', value: creature.details.creatureKind },
    ...(playerFacingName === null ? [] : [{ label: 'Player-facing name', value: playerFacingName }]),
    ...(creature.details.descriptionAndSensoryCues === null || creature.details.descriptionAndSensoryCues === ''
      ? []
      : [{ label: 'Description', value: creature.details.descriptionAndSensoryCues, clamp: true }]),
  ]
}

/**
 * The Item rows of a Mention summary (specs/mentions/ux.md section 7.4): the holder's name ("No one" while no one
 * holds it), whether it is part of a Scene that has been played, and the start of the Player-facing description. No
 * Description row when the description is empty.
 */
export function itemSummaryFacts(item: Item, holderName: string | null): SummaryFact[] {
  const description = richTextPlainText(item.playerFacingDescription)
  return [
    { label: 'Held by', value: item.holder === null ? 'No one' : (holderName ?? UNNAMED_INVESTIGATOR) },
    { label: 'Played', value: hasBeenPlayed(item) ? 'Part of a Scene that has been played' : 'Not yet' },
    ...(description === '' ? [] : [{ label: 'Description', value: description, clamp: true }]),
  ]
}

/** What the Reveals row of a Handout summary counts (specs/mentions/ux.md section 7.4); null while there is no row. */
export interface HandoutRevealCount {
  count: number
  present: number
}

/**
 * The Handout rows of a Mention summary (specs/mentions/ux.md section 7.4): the kind, the visibility, the owner ("This
 * Scene", the owning Scene's title, or the owning Item's name, resolved by the caller), and the Reveal status. A
 * Reveals row only for a non-null count.
 */
export function handoutSummaryFacts(
  handout: { kind: HandoutKind; visibility: HandoutVisibility },
  ownerLabel: string,
  revealed: HandoutRevealCount | null,
): SummaryFact[] {
  return [
    { label: 'Kind', value: HANDOUT_KIND_LABELS[handout.kind] },
    { label: 'Visibility', value: HANDOUT_VISIBILITY_LABELS[handout.visibility] },
    { label: 'Handout of', value: ownerLabel },
    ...(revealed === null ? [] : [{ label: 'Reveals', value: `Revealed to ${revealed.count} of ${revealed.present} present` }]),
  ]
}
