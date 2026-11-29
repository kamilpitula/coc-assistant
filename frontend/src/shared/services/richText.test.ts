import { describe, expect, it } from 'vitest'

import {
  isEmptyRichText,
  RICH_TEXT_NODES,
  richTextEditorNodes,
  richTextNodesFor,
  type RichTextProfile,
} from '@/shared/services/richText'
import type { RichTextDocument } from '@/shared/types/RichText'

const mentionOnly: RichTextDocument = {
  root: {
    type: 'root',
    children: [
      {
        type: 'paragraph',
        children: [
          {
            type: 'mention',
            version: 1,
            targetType: 'HumanNpc',
            targetId: '11111111-1111-1111-1111-111111111111',
            lastKnownName: 'Mr. Knott',
          },
        ],
      },
    ],
  },
}

describe('rich-text profiles', () => {
  it.each([['standard', 'sceneKeeperNotes'] as RichTextProfile[]])('builds a node list for the %s profile', (profile) => {
    expect(richTextNodesFor(profile)).toEqual(expect.arrayContaining([...RICH_TEXT_NODES]))
  })

  it('registers more nodes for Scene Keeper notes than for the standard profile', () => {
    const standard = richTextNodesFor('standard').map((node) => node.getType())
    const sceneKeeperNotes = richTextNodesFor('sceneKeeperNotes').map((node) => node.getType())

    expect(standard).not.toContain('mention')
    expect(sceneKeeperNotes).toContain('mention')
    expect(sceneKeeperNotes).toEqual(expect.arrayContaining(standard))
  })

  it('registers the Mention in the standard editor only so a paste flattens to plain text', () => {
    const standard = richTextEditorNodes('standard').map((node) => node.getType())
    const sceneKeeperNotes = richTextEditorNodes('sceneKeeperNotes').map((node) => node.getType())

    expect(standard).toContain('mention')
    expect(sceneKeeperNotes).toContain('mention')
  })

  it('counts a Mention-only document as content', () => {
    expect(isEmptyRichText(mentionOnly)).toBe(false)
  })
})
