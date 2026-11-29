import { CircleSlash, FileText, Package, Skull, UserRound, VenetianMask, type LucideIcon } from 'lucide-react'

import type { MentionTargetType } from '@/shared/components/mention-menu/mention-candidate'
import { useMentionName } from '@/shared/components/mention-chip/mention-names-context'
import { cn } from '@/shared/components/utils'

const TYPE_ICONS: Record<string, LucideIcon> = {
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
}

/**
 * A Mention in Keeper notes (specs/mentions/ux.md section 5): the same inline chip in the editor and in reading. It shows
 * the resolved current name, or "Removed: {last known name}" when the target no longer resolves. Never a link and never
 * focusable; clicking is PBI-MEN-003.
 */
export function MentionChip({ targetType, targetId, lastKnownName }: MentionChipProps) {
  const resolved = useMentionName(targetType, targetId)
  const removed = resolved === null
  const shownName = removed || resolved === undefined ? lastKnownName : resolved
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
