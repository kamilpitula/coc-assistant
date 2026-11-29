import { $createTextNode, type TextNode } from 'lexical'

import { MenuOption } from '@lexical/react/LexicalMenuOption'

import type { MentionCandidate } from '@/shared/components/mention-menu/mention-candidate'
import { $createMentionNode } from '@/shared/components/mention-node/mention-node'

/** One selectable Mention row: a candidate that inserts a Mention of its target. */
export class MentionMenuOption extends MenuOption {
  candidate: MentionCandidate

  constructor(candidate: MentionCandidate) {
    super(candidate.key)
    this.candidate = candidate
  }
}

/**
 * Replaces the "@text" node with the candidate's Mention chip and one space, with the caret after the space
 * (specs/mentions/ux.md section 4.2, Insert). Call inside an editor update.
 */
export function insertMentionCandidate(candidate: MentionCandidate, nodeToReplace: TextNode | null): void {
  const mention = $createMentionNode({
    targetType: candidate.targetType,
    targetId: candidate.targetId,
    lastKnownName: candidate.name,
    ownerType: candidate.ownerType ?? undefined,
    ownerId: candidate.ownerId ?? undefined,
  })
  if (nodeToReplace !== null) {
    nodeToReplace.replace(mention)
  }
  const space = $createTextNode(' ')
  mention.insertAfter(space)
  space.select()
}
