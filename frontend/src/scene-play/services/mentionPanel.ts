import type { SceneMentionMaterial } from '@/scenario-preparation/components/keeper-notes-section/keeper-notes-section'
import type { MentionTarget } from '@/shared/components/mention-chip/mentionPage'
import type { OpenPanel } from '@/shared/components/side-panel/sidePanelParams'

/**
 * The side panel a Mention opens on the Keeper's Active Scene (specs/mentions/spec.md, Click), or null when no panel
 * fits and the chip navigates to the target's page instead. A Non-Player Entity linked more than once opens its first
 * link's panel; only the panel uses a link id, the page is always the profile.
 */
export function mentionPanelOf(target: MentionTarget, material: SceneMentionMaterial): OpenPanel | null {
  switch (target.targetType) {
    case 'Investigator':
      return material.investigatorsPresent.includes(target.targetId) ? { type: 'clues', investigatorId: target.targetId } : null
    case 'HumanNpc':
    case 'MythosCreature':
      return entityPanelOf(target, material)
    case 'Item':
      return material.itemLinks.some((link) => link.item.id === target.targetId) ? { type: 'item', itemId: target.targetId } : null
    case 'Handout':
      return handoutPanelOf(target, material)
  }
}

/** The entity panel with the first matching link's id, or null when this Scene does not link the profile. */
function entityPanelOf(target: MentionTarget, material: SceneMentionMaterial): OpenPanel | null {
  const type = target.targetType === 'HumanNpc' ? 'HumanNpc' : 'MythosCreature'
  const link = material.nonPlayerEntityLinks.find((candidate) => candidate.nonPlayerEntity.type === type && candidate.nonPlayerEntity.id === target.targetId)
  return link === undefined ? null : { type: 'entity', linkId: link.id }
}

/** The handout panel when the Handout is this Scene's or one of its linked Items', or null otherwise. */
function handoutPanelOf(target: MentionTarget, material: SceneMentionMaterial): OpenPanel | null {
  if (target.ownerType === 'Scene') {
    return material.handouts.some((handout) => handout.id === target.targetId) ? { type: 'handout', handoutId: target.targetId } : null
  }
  if (target.ownerType === 'Item' && target.ownerId !== null) {
    const link = material.itemLinks.find((candidate) => candidate.item.id === target.ownerId)
    return link?.item.handouts.some((handout) => handout.id === target.targetId) === true ? { type: 'handout', handoutId: target.targetId } : null
  }
  return null
}
