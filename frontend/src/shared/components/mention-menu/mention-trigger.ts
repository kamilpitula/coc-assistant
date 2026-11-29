import type { MenuTextMatch } from '@lexical/react/LexicalTypeaheadMenuPlugin'
import { $getSelection, $isRangeSelection, type LexicalEditor } from 'lexical'
import { $findMatchingParent } from '@lexical/utils'
import { $isLinkNode } from '@lexical/link'

/** The longest query after "@" the menu filters by (specs/mentions/ux.md section 4.2). */
export const MENTION_QUERY_MAX_LENGTH = 40

const triggerPattern = new RegExp(`(^|\\s|\\()(@((?:[^@\\n]){0,${MENTION_QUERY_MAX_LENGTH}})$)`)

/**
 * Matches "@" typed at a word start (the start of the text, or after a space or "(") with up to 40 characters of
 * query after it. An "@" inside a word does nothing, and two spaces in a row close the menu.
 */
export function mentionTriggerMatch(text: string): MenuTextMatch | null {
  const match = triggerPattern.exec(text)
  if (match === null) {
    return null
  }
  const matchingString = match[3]
  if (matchingString.includes('  ')) {
    return null
  }
  return { leadOffset: match.index + match[1].length, matchingString, replaceableString: match[2] }
}

/** A trigger dismissed by Escape: while the query still extends it, the menu stays closed until a new "@" is typed. */
export interface DismissedMentionTrigger {
  leadOffset: number
  query: string
}

/**
 * Tracks an Escape-dismissed trigger: a later match is suppressed while its query still extends the dismissed one, and
 * the dismissal clears once the caret moves to a new "@" or the query no longer extends it.
 */
export function createDismissalTracker() {
  let dismissed: DismissedMentionTrigger | null = null
  return {
    dismiss(match: DismissedMentionTrigger | null) {
      dismissed = match
    },
    isDismissed(match: DismissedMentionTrigger): boolean {
      if (dismissed === null) {
        return false
      }
      const stillExtending =
        match.leadOffset === dismissed.leadOffset &&
        match.query.startsWith(dismissed.query) &&
        !match.query.slice(dismissed.query.length).includes('@')
      if (!stillExtending) {
        dismissed = null
      }
      return stillExtending
    },
  }
}

/**
 * Builds the plugin trigger: the "@" match above, suppressed while it still extends an Escape-dismissed trigger, and
 * never inside a web link.
 */
export function createMentionTrigger(isDismissed: (match: DismissedMentionTrigger) => boolean) {
  return (text: string, editor: LexicalEditor): MenuTextMatch | null => {
    const match = mentionTriggerMatch(text)
    if (match === null || isDismissed({ leadOffset: match.leadOffset, query: match.matchingString })) {
      return null
    }
    const insideLink = editor.getEditorState().read(() => {
      const selection = $getSelection()
      return $isRangeSelection(selection) && $findMatchingParent(selection.anchor.getNode(), $isLinkNode) !== null
    })
    return insideLink ? null : match
  }
}
