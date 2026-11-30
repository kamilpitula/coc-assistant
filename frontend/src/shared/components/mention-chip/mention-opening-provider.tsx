import type { ReactNode } from 'react'

import { MentionOpeningContext, type MentionOpening } from '@/shared/components/mention-chip/mention-opening-context'

/** The host page's Mention opening for the chips below (PBI-MEN-003 design record D3). */
export function MentionOpeningProvider({ opening, children }: { opening: MentionOpening; children: ReactNode }) {
  return <MentionOpeningContext.Provider value={opening}>{children}</MentionOpeningContext.Provider>
}
