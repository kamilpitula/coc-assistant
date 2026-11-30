import { describe, expect, it } from 'vitest'

import { withResolvedMentionNames } from '@/scenario-preparation/services/mentionNames'
import type { KeeperNotesMention } from '@/scenario-preparation/types/Scene'
import type { RichTextDocument } from '@/shared/types/RichText'

function mentionNode(targetType: string, targetId: string, lastKnownName: string, owner?: { ownerType: string; ownerId: string }) {
  return { type: 'mention', version: 1, targetType, targetId, lastKnownName, ownerType: owner?.ownerType ?? null, ownerId: owner?.ownerId ?? null }
}

function notesDocument(...children: unknown[]): RichTextDocument {
  return { root: { type: 'root', children: [{ type: 'paragraph', children }] } }
}

const mentions: KeeperNotesMention[] = [
  { targetType: 'HumanNpc', targetId: 'n1', ownerType: null, ownerId: null, ownerScenarioId: null, name: 'Mr. Knott', revealedToPresentCount: null },
  { targetType: 'Item', targetId: 'k1', ownerType: null, ownerId: null, ownerScenarioId: null, name: null, revealedToPresentCount: null },
]

describe('withResolvedMentionNames', () => {
  it('takes the current name as the last known name for resolved entries', () => {
    const document = notesDocument(mentionNode('HumanNpc', 'n1', 'Old name'))

    const resolved = withResolvedMentionNames(document, mentions)

    expect(resolved).not.toBeNull()
    expect(resolved?.root.children[0]).toMatchObject({ children: [expect.objectContaining({ lastKnownName: 'Mr. Knott' })] })
  })

  it('leaves removed and unresolved Mentions unchanged', () => {
    const document = notesDocument(
      mentionNode('Item', 'k1', "Walter's ring"),
      mentionNode('HumanNpc', 'unknown', 'A stranger'),
    )

    const resolved = withResolvedMentionNames(document, mentions)

    expect(resolved).toEqual(document)
  })

  it('does not change the document it was given', () => {
    const document = notesDocument(mentionNode('HumanNpc', 'n1', 'Old name'))

    withResolvedMentionNames(document, mentions)

    expect(document.root.children[0]).toMatchObject({ children: [expect.objectContaining({ lastKnownName: 'Old name' })] })
  })

  it('leaves a document without Mentions unchanged', () => {
    const document = notesDocument({ type: 'text', text: 'Cellar key' })

    expect(withResolvedMentionNames(document, mentions)).toEqual(document)
  })
})
