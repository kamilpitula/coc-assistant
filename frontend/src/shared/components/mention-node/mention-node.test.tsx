import { render, screen } from '@testing-library/react'
import { $getRoot } from 'lexical'
import { describe, expect, it } from 'vitest'

import { $createMentionNode, $isMentionNode, MentionNode } from '@/shared/components/mention-node/mention-node'
import { MentionNamesProvider } from '@/shared/components/mention-chip/mention-names-provider'
import { createTestEditor, loadDocument, serialize } from '@/shared/test-support/richTextEditor'

const handoutMention = {
  type: 'mention',
  version: 1,
  targetType: 'Handout',
  targetId: '11111111-1111-1111-1111-111111111111',
  lastKnownName: 'The front door',
  ownerType: 'Scene',
  ownerId: '22222222-2222-2222-2222-222222222222',
}

const documentWithMention = {
  root: {
    type: 'root',
    children: [{ type: 'paragraph', children: [handoutMention] }],
  },
}

describe('mention node', () => {
  it('has the mention type', () => {
    expect(MentionNode.getType()).toBe('mention')
  })

  it('recognizes Mention nodes', () => {
    const editor = createTestEditor('sceneKeeperNotes')
    editor.update(
      () => {
        const node = $createMentionNode({ targetType: 'Item', targetId: 'id', lastKnownName: 'The diary' })
        expect(node.getType()).toBe('mention')
        expect($isMentionNode(node)).toBe(true)
        expect($isMentionNode(null)).toBe(false)
      },
      { discrete: true },
    )
  })

  it('loads a Mention from a document', () => {
    const editor = createTestEditor('sceneKeeperNotes')

    loadDocument(editor, documentWithMention)

    editor.getEditorState().read(() => {
      const paragraph = $getRoot().getFirstChildOrThrow()
      const node = 'getFirstChild' in paragraph && typeof paragraph.getFirstChild === 'function' ? paragraph.getFirstChild() : null
      expect($isMentionNode(node)).toBe(true)
      if ($isMentionNode(node)) {
        expect(node.__targetType).toBe('Handout')
        expect(node.__targetId).toBe('11111111-1111-1111-1111-111111111111')
        expect(node.__lastKnownName).toBe('The front door')
        expect(node.__ownerType).toBe('Scene')
        expect(node.__ownerId).toBe('22222222-2222-2222-2222-222222222222')
        expect(node.getTextContent()).toBe('The front door')
      }
    })
  })

  it('serializes a Mention with its target and owner', () => {
    const editor = createTestEditor('sceneKeeperNotes')

    loadDocument(editor, documentWithMention)

    expect(JSON.stringify(serialize(editor))).toContain(JSON.stringify(handoutMention).slice(1, -1))
  })

  it('decorates a Mention with the chip showing the stored name', () => {
    const editor = createTestEditor('sceneKeeperNotes')
    let decorated: React.ReactElement | null = null
    editor.update(
      () => {
        decorated = $createMentionNode({ targetType: 'HumanNpc', targetId: 'n1', lastKnownName: 'Mr. Knott' }).decorate()
      },
      { discrete: true },
    )

    render(<MentionNamesProvider mentions={[]}>{decorated}</MentionNamesProvider>)

    expect(screen.getByText('Mr. Knott')).toBeInTheDocument()
  })
})
