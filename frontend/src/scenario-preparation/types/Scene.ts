import type { HandoutSummary } from '@/scenario-preparation/types/Handout'
import type { ItemLink } from '@/scenario-preparation/types/Item'
import type { NonPlayerEntitySummary, NonPlayerEntityType } from '@/scenario-preparation/types/NonPlayerEntity'
import type { RichTextDocument } from '@/shared/types/RichText'

export type SceneStatus = 'Prepared' | 'Active' | 'Finished'

/** A Scene as listed on its Scenario. The server's position is never sent; list order is the prepared order. */
export interface SceneSummary {
  id: string
  title: string
  status: SceneStatus
  /** ISO 8601, set once the Scene is Active. */
  startedAt: string | null
  /** ISO 8601, set once the Scene is Finished. */
  finishedAt: string | null
}

/**
 * A Scene's link to one Human NPC or Mythos Creature: a reference with the live profile name (Keeper-only) beside the
 * Player-facing name and rich-text description, the only parts a Player ever receives (specs/scenario-preparation/spec.md).
 */
export interface NonPlayerEntityLink {
  id: string
  nonPlayerEntity: NonPlayerEntitySummary
  playerFacingName: string
  playerFacingDescription: RichTextDocument | null
}

/** A Mention target with its current name, or a null name when the target no longer resolves (specs/mentions/spec.md, Resolution). */
export interface KeeperNotesMention {
  targetType: 'Investigator' | 'HumanNpc' | 'MythosCreature' | 'Item' | 'Handout'
  targetId: string
  ownerType: 'Scene' | 'Item' | null
  ownerId: string | null
  /** The owning Scenario of a Scene-owned Handout Mention, resolved on the Scene read; null otherwise. */
  ownerScenarioId: string | null
  name: string | null
  /** How many Investigators present a Handout Mention's Reveals reached; non-null only for a Player-facing Handout Mention of an Active or Finished Scene (PBI-MEN-004 D2). */
  revealedToPresentCount: number | null
}

/**
 * A Scene with its location ("" when empty), rich-text Keeper notes (null when none) and their own version (ADR 0037),
 * its Non-Player Entity links and Item links in the order linked, its Handouts in stored order (without their text),
 * the ids of the Investigators present, and the Mention targets resolved from the Keeper notes.
 */
export interface Scene extends SceneSummary {
  location: string
  keeperNotes: RichTextDocument | null
  /** The Keeper notes' own version; a save names the version it was based on. */
  notesVersion: number
  nonPlayerEntityLinks: NonPlayerEntityLink[]
  itemLinks: ItemLink[]
  handouts: HandoutSummary[]
  investigatorsPresent: string[]
  keeperNotesMentions: KeeperNotesMention[]
}

/** What the Keeper enters for a link (specs/scenario-preparation/ux.md section 33); the entity is chosen once, when linking. */
export interface NonPlayerEntityLinkInput {
  playerFacingName: string
  playerFacingDescription: RichTextDocument | null
}

/** The entity chosen in the picker: its wire type and id. */
export interface NonPlayerEntityReference {
  type: NonPlayerEntityType
  id: string
}

export interface NewNonPlayerEntityLinkInput extends NonPlayerEntityLinkInput {
  nonPlayerEntity: NonPlayerEntityReference
}

/** The longest Player-facing name (specs/scenario-preparation/spec.md). */
export const PLAYER_FACING_NAME_MAX_LENGTH = 200

export type NonPlayerEntityLinkField = 'nonPlayerEntity' | 'playerFacingName' | 'playerFacingDescription'

/** What the Keeper enters for a Scene (specs/scenario-preparation/ux.md sections 13 and 14). */
export interface SceneInput {
  title: string
  location: string
  keeperNotes: RichTextDocument | null
}

/** What the Keeper changes on a Scene's title and location form; Keeper notes save through their own endpoint (ADR 0037). */
export interface SceneEditInput {
  title: string
  location: string
}

/** The longest Scene title and location (specs/scenario-preparation/spec.md). */
export const SCENE_TITLE_MAX_LENGTH = 200
export const SCENE_LOCATION_MAX_LENGTH = 200

export type SceneField = 'title' | 'location' | 'keeperNotes'
