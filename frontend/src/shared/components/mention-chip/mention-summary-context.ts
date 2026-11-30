import { createContext, useContext, type ReactNode } from 'react'

import type { MentionTarget } from '@/shared/components/mention-chip/mentionPage'

/**
 * How a Mention chip renders its target's summary (PBI-MEN-004 design record D3, Strategy): the host injects its own
 * render function, so the chip in `shared` stays slice-free. Null means no card: Removed, unresolved, page-less, and
 * editor chips never mount one. The function (not a component type) is stored so a changing material never remounts
 * the card.
 */
export interface MentionSummary {
  render: (target: MentionTarget) => ReactNode
}

const MentionSummaryContext = createContext<MentionSummary | null>(null)

export { MentionSummaryContext }

/** How the enclosing host renders a Mention's summary, or null when chips have no card. */
export function useMentionSummary(): MentionSummary | null {
  return useContext(MentionSummaryContext)
}
