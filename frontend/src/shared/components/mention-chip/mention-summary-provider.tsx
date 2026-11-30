import type { ReactNode } from 'react'

import { MentionSummaryContext, type MentionSummary } from '@/shared/components/mention-chip/mention-summary-context'

/** The host's Mention summary rendering for the chips below (PBI-MEN-004 design record D3). */
export function MentionSummaryProvider({ summary, children }: { summary: MentionSummary; children: ReactNode }) {
  return <MentionSummaryContext.Provider value={summary}>{children}</MentionSummaryContext.Provider>
}
