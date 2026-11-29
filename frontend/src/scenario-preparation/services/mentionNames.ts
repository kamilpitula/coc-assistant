import type { KeeperNotesMention } from '@/scenario-preparation/types/Scene'
import type { RichTextDocument } from '@/shared/types/RichText'

function entryKey(targetType: string, targetId: string): string {
  return `${targetType}:${targetId}`
}

function refreshNode(node: unknown, names: ReadonlyMap<string, string>): void {
  if (typeof node !== 'object' || node === null) {
    return
  }
  const candidate = node as { type?: unknown; targetType?: unknown; targetId?: unknown; lastKnownName?: unknown; children?: unknown }
  if (
    candidate.type === 'mention' &&
    typeof candidate.targetType === 'string' &&
    typeof candidate.targetId === 'string' &&
    typeof candidate.lastKnownName === 'string'
  ) {
    const name = names.get(entryKey(candidate.targetType, candidate.targetId))
    if (name !== undefined) {
      candidate.lastKnownName = name
    }
  }
  if (Array.isArray(candidate.children)) {
    candidate.children.forEach((child) => refreshNode(child, names))
  }
}

/**
 * Takes the current name as the last known name for Mentions whose target still exists (design record PBI-MEN-001, D4),
 * before the editor mounts. Returns a copy; the document it was given is unchanged. A Mention the read has no entry
 * for, or whose target no longer resolves, keeps its stored name. This is not a change and saves nothing by itself.
 */
export function withResolvedMentionNames(document: RichTextDocument | null, mentions: readonly KeeperNotesMention[]): RichTextDocument | null {
  if (document === null) {
    return null
  }
  const names = new Map(
    mentions.flatMap((mention) => (mention.name === null ? [] : [[entryKey(mention.targetType, mention.targetId), mention.name]] as const)),
  )
  if (names.size === 0) {
    return document
  }
  const copy = JSON.parse(JSON.stringify(document)) as RichTextDocument
  refreshNode(copy.root, names)
  return copy
}
