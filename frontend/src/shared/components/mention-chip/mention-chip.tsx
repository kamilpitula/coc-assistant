import { CircleSlash, FileText, Package, Skull, UserRound, VenetianMask, type LucideIcon } from 'lucide-react'

import type { MentionOwnerType, MentionTargetType } from '@/shared/components/mention-menu/mention-candidate'
import { LiveMentionChip } from '@/shared/components/mention-chip/live-mention-chip'
import { useMentionEntry } from '@/shared/components/mention-chip/mention-names-context'
import { useMentionOpening } from '@/shared/components/mention-chip/mention-opening-context'
import { mentionPageOf } from '@/shared/components/mention-chip/mentionPage'
import { cn } from '@/shared/components/utils'

/** The type icon of each Mention target, shared with the summary card header (specs/mentions/ux.md section 7.3). */
export const TYPE_ICONS: Record<string, LucideIcon> = {
  Investigator: UserRound,
  HumanNpc: VenetianMask,
  MythosCreature: Skull,
  Item: Package,
  Handout: FileText,
}

interface MentionChipProps {
  targetType: MentionTargetType
  targetId: string
  /** The name shown at insertion, and still shown when the read has no entry yet. */
  lastKnownName: string
  ownerType?: MentionOwnerType | null
  ownerId?: string | null
}

/**
 * A Mention in Keeper notes (specs/mentions/ux.md sections 5 and 6): the same inline chip in the editor and in
 * reading. It shows the resolved current name, or "Removed: {last known name}" when the target no longer resolves. In
 * the reading state with a Mention opening, a live chip is a link to its target's page that opens the matching side
 * panel on a plain click; without an opening (and always in the editor) it is never a link and never focusable.
 */
export function MentionChip({ targetType, targetId, lastKnownName, ownerType = null, ownerId = null }: MentionChipProps) {
  const entry = useMentionEntry(targetType, targetId)
  const opening = useMentionOpening()
  if (entry === undefined || entry.name === null || opening === null) {
    return <MentionChipBody removed={entry?.name === null} targetType={targetType} shownName={entry?.name ?? lastKnownName} />
  }

  const page = mentionPageOf(opening.campaignId, { targetType, targetId, ownerType, ownerId }, entry, opening.from)
  if (page === null) {
    return <MentionChipBody removed={false} targetType={targetType} shownName={entry.name} />
  }

  return <LiveMentionChip target={{ targetType, targetId, ownerType, ownerId }} shownName={entry.name} page={page} opening={opening} />
}

export function MentionChipBody({ removed, targetType, shownName }: { removed: boolean; targetType: MentionTargetType; shownName: string }) {
  const Icon = removed ? CircleSlash : (TYPE_ICONS[targetType] ?? FileText)

  return (
    <span
      data-mention-chip={true}
      data-removed={removed ? 'true' : undefined}
      className={cn(
        'inline rounded border border-input bg-muted px-1 font-normal break-words [box-decoration-break:clone]',
        removed && 'border-dashed text-muted-foreground',
      )}
    >
      <Icon aria-hidden="true" className="mr-0.5 inline size-3.5 align-[-2px]" />
      {removed ? `Removed: ${shownName}` : shownName}
    </span>
  )
}
