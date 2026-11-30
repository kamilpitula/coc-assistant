import { createContext, useContext } from 'react'

import type { MentionTargetType } from '@/shared/components/mention-menu/mention-candidate'

/** One Mention target with its current name, or a null name when the target no longer resolves. Structurally matches the Scene read's Mention entries. */
export interface MentionNameEntry {
  targetType: MentionTargetType
  targetId: string
  ownerType: string | null
  ownerId: string | null
  ownerScenarioId: string | null
  name: string | null
  /** How many Investigators present a Handout Mention's Reveals reached; non-null only for an eligible Handout Mention. */
  revealedToPresentCount: number | null
}

/** The resolved Mention entries by Mention target, or undefined for a Mention the read has no entry for yet. */
export type MentionNames = ReadonlyMap<string, MentionNameEntry>

const MentionNamesContext = createContext<MentionNames>(new Map())

export { MentionNamesContext }

export function mentionNameKey(targetType: string, targetId: string): string {
  return `${targetType}:${targetId}`
}

/** The resolved entry for a Mention target, or undefined when the read has no entry for it yet. */
export function useMentionEntry(targetType: string, targetId: string): MentionNameEntry | undefined {
  return useContext(MentionNamesContext).get(mentionNameKey(targetType, targetId))
}

/** The resolved name for a Mention target, or undefined when the read has no entry for it yet. */
export function useMentionName(targetType: string, targetId: string): string | null | undefined {
  return useMentionEntry(targetType, targetId)?.name
}
