import { createContext, useContext } from 'react'

import type { Origin } from '@/shared/components/back-link/backLinkOrigin'
import type { MentionTarget } from '@/shared/components/mention-chip/mentionPage'
import type { OpenPanel } from '@/shared/components/side-panel/sidePanelParams'

/**
 * How a Mention chip opens its target (PBI-MEN-003 design record D3, Strategy): the host page injects its own panel
 * mapping, so the chip in `shared` stays slice-free. Null means no links: the reading state without a host, and always
 * the editor.
 */
export interface MentionOpening {
  campaignId: string
  from?: Origin
  panelOf?: (target: MentionTarget) => OpenPanel | null
  openPanel?: (panel: OpenPanel, trigger: HTMLElement) => void
}

const MentionOpeningContext = createContext<MentionOpening | null>(null)

export { MentionOpeningContext }

/** How the enclosing host opens a Mention, or null when chips are no links. */
export function useMentionOpening(): MentionOpening | null {
  return useContext(MentionOpeningContext)
}
