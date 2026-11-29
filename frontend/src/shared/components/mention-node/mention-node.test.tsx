import { act, fireEvent, render, screen } from '@testing-library/react'
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $getSelection,
  $isElementNode,
  $isTextNode,
  type LexicalEditor,
} from 'lexical'
import { describe, expect, it } from 'vitest'

import { $createMentionNode, $isMentionNode, MentionNode } from '@/shared/components/mention-node/mention-node'
import { MentionNamesProvider } from '@/shared/components/mention-chip/mention-names-provider'
import { RichTextEditor } from '@/shared/components/rich-text-editor/rich-text-editor'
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

function knottNode() {
  return $createMentionNode({ targetType: 'HumanNpc', targetId: 'n1', lastKnownName: 'Mr. Knott' })
}

function setContent(editor: LexicalEditor, children: () => Array<ReturnType<typeof $createTextNode> | MentionNode>): void {
  editor.update(
    () => {
      const root = $getRoot().clear()
      const paragraph = $createParagraphNode()
      paragraph.append(...children())
      root.append(paragraph)
    },
    { discrete: true },
  )
}

function selectText(editor: LexicalEditor, childIndex: number, offset: number): void {
  editor.update(
    () => {
      const paragraph = $getRoot().getFirstChildOrThrow()
      if ($isElementNode(paragraph)) {
        const node = paragraph.getChildren()[childIndex]
        if ($isTextNode(node)) {
          node.select(offset, offset)
        }
      }
    },
    { discrete: true },
  )
}

function renderSceneEditor(): { editable: HTMLElement; editor: LexicalEditor } {
  render(
    <div>
      <span id="label">Keeper notes</span>
      <RichTextEditor id="notes" labelledBy="label" initialValue={null} onChange={() => undefined} profile="sceneKeeperNotes" />
    </div>,
  )
  const editable = screen.getByRole('textbox', { name: 'Keeper notes' }) as HTMLElement & { __lexicalEditor?: LexicalEditor }
  return { editable, editor: editable.__lexicalEditor as LexicalEditor }
}

async function pressKey(editable: HTMLElement, key: 'Backspace' | 'Delete'): Promise<void> {
  await act(async () => {
    fireEvent.keyDown(editable, { key })
  })
}

function childTexts(editor: LexicalEditor): string[] {
  return editor.getEditorState().read(() => {
    const paragraph = $getRoot().getFirstChildOrThrow()
    if (!$isElementNode(paragraph)) {
      return []
    }
    return paragraph.getChildren().map((child) => ($isTextNode(child) ? child.getTextContent() : $isMentionNode(child) ? '[mention]' : '?'))
  })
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

  it('removes the chip whole on Backspace right after it, keeping the surrounding text', async () => {
    const { editable, editor } = renderSceneEditor()
    setContent(editor, () => [$createTextNode('Meet '), knottNode(), $createTextNode(' soon.')])
    selectText(editor, 2, 0)
    await pressKey(editable, 'Backspace')

    expect(childTexts(editor)).toEqual(['Meet  soon.'])
    expect(JSON.stringify(serialize(editor))).not.toContain('"type":"mention"')
  })

  it('removes the chip whole on Delete right before it', async () => {
    const { editable, editor } = renderSceneEditor()
    setContent(editor, () => [$createTextNode('Meet '), knottNode(), $createTextNode(' soon.')])
    selectText(editor, 0, 5)
    await pressKey(editable, 'Delete')

    expect(childTexts(editor)).toEqual(['Meet  soon.'])
    expect(JSON.stringify(serialize(editor))).not.toContain('"type":"mention"')
  })

  it('removes the chip with the caret right after it even when a trailing space follows', async () => {
    const { editable, editor } = renderSceneEditor()
    setContent(editor, () => [knottNode(), $createTextNode(' soon.')])
    selectText(editor, 1, 0)
    await pressKey(editable, 'Backspace')

    expect(childTexts(editor)).toEqual([' soon.'])
    expect(JSON.stringify(serialize(editor))).not.toContain('"type":"mention"')
  })

  it('removes a chip at the start of a block on Backspace from the text after it', async () => {
    const { editable, editor } = renderSceneEditor()
    setContent(editor, () => [knottNode(), $createTextNode('Cellar')])
    selectText(editor, 1, 0)
    await pressKey(editable, 'Backspace')

    expect(childTexts(editor)).toEqual(['Cellar'])
    expect(JSON.stringify(serialize(editor))).not.toContain('"type":"mention"')
  })

  it('inserts typed text next to a chip without changing it', async () => {
    const { editor } = renderSceneEditor()
    setContent(editor, () => [$createTextNode('Meet '), knottNode(), $createTextNode(' soon.')])
    selectText(editor, 2, 0)
    await act(async () => {
      editor.update(() => {
        $getSelection()?.insertText('very ')
      })
    })

    expect(childTexts(editor)).toEqual(['Meet ', '[mention]', 'very  soon.'])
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
