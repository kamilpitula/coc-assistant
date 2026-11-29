import { useMemo, type ReactNode } from 'react'

import { MentionNamesContext, mentionNameKey, type MentionNameEntry } from '@/shared/components/mention-chip/mention-names-context'

/**
 * Carries the Mention names a Scene read resolved into the chips below (specs/mentions/spec.md, Resolution). Set by the
 * Keeper notes section; a Mention the read has no entry for yet keeps its stored name.
 */
export function MentionNamesProvider({ mentions, children }: { mentions: readonly MentionNameEntry[]; children: ReactNode }) {
  const names = useMemo(
    () => new Map(mentions.map((mention) => [mentionNameKey(mention.targetType, mention.targetId), mention.name])),
    [mentions],
  )

  return <MentionNamesContext.Provider value={names}>{children}</MentionNamesContext.Provider>
}
