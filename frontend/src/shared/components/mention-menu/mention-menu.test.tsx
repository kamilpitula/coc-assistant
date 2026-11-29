import { $createLinkNode } from '@lexical/link'
import { LexicalComposer } from '@lexical/react/LexicalComposer'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { $createParagraphNode, $createTextNode, $getRoot, $getSelection, $isRangeSelection, type LexicalEditor } from 'lexical'
import { describe, expect, it, vi } from 'vitest'

import type { MentionCandidate } from '@/shared/components/mention-menu/mention-candidate'
import { insertMentionCandidate, MentionMenuOption } from '@/shared/components/mention-menu/mention-menu-option'
import { MentionMenuList, MentionMenuPortal } from '@/shared/components/mention-menu/mention-menu'
import { createDismissalTracker, createMentionTrigger } from '@/shared/components/mention-menu/mention-trigger'
import { RichTextEditor } from '@/shared/components/rich-text-editor/rich-text-editor'
import { createTestEditor } from '@/shared/test-support/richTextEditor'

const knott: MentionCandidate = { key: 'HumanNpc:n1', targetType: 'HumanNpc', targetId: 'n1', name: 'Mr. Knott', detail: 'Human NPC', ownerType: null, ownerId: null, group: 'scene', subheading: 'Non-Player Entities' }
const diary: MentionCandidate = { key: 'Item:k1', targetType: 'Item', targetId: 'k1', name: "Walter Corbitt's diary", detail: 'Item', ownerType: null, ownerId: null, group: 'scene', subheading: 'Items' }
const harvey: MentionCandidate = { key: 'Investigator:harvey', targetType: 'Investigator', targetId: 'harvey', name: 'Harvey Walters', detail: 'Approved Investigator', ownerType: null, ownerId: null, group: 'scene', subheading: 'Investigators' }
const door: MentionCandidate = { key: 'Handout:h1', targetType: 'Handout', targetId: 'h1', name: 'The front door', detail: 'Handout of this Scene', ownerType: 'Scene', ownerId: 's1', group: 'scene', subheading: 'Handouts' }
const lucy: MentionCandidate = { key: 'Investigator:lucy', targetType: 'Investigator', targetId: 'lucy', name: 'Lucy Ward', detail: 'Approved Investigator', ownerType: null, ownerId: null, group: 'campaign', subheading: 'Investigators' }
const ring: MentionCandidate = { key: 'Item:k2', targetType: 'Item', targetId: 'k2', name: "Walter's ring", detail: 'Item', ownerType: null, ownerId: null, group: 'campaign', subheading: 'Items' }

function listProps(overrides: Partial<Parameters<typeof MentionMenuList>[0]> = {}) {
  const shown = [harvey, knott, diary, door]
  return {
    menuId: 'menu',
    matchingString: '',
    candidates: shown,
    shown,
    targetsState: 'ready' as const,
    options: shown.map((candidate) => new MentionMenuOption(candidate)),
    selectedIndex: 0 as number | null,
    onHighlight: vi.fn(),
    onSelect: vi.fn(),
    ...overrides,
  }
}

/** The list names the highlighted option on the editor, so it renders inside a composer. */
function renderList(props: Parameters<typeof MentionMenuList>[0]) {
  return render(
    <LexicalComposer
      initialConfig={{ namespace: 'mention-menu-test', onError: (error) => { throw error } }}
    >
      <MentionMenuList {...props} />
    </LexicalComposer>,
  )
}

describe('mention menu list', () => {
  it('groups this Scene material under This Scene with type subheadings', () => {
    renderList(listProps())

    expect(screen.getByRole('listbox', { name: 'Mention suggestions' })).toBeInTheDocument()
    expect(screen.getByText('This Scene')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'This Scene: Non-Player Entities' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Mr. Knott, Human NPC' })).toBeInTheDocument()
  })

  it('shows the empty state for a Scene with no material', () => {
    renderList(listProps({ candidates: [], shown: [], options: [] }))

    expect(screen.getByText('Nothing to mention yet.')).toBeInTheDocument()
  })

  it('shows the no-match state with a polite live region', () => {
    renderList(listProps({ matchingString: 'zzz', shown: [], options: [] }))

    expect(screen.getByText('No matches.')).toBeInTheDocument()
    expect(screen.getByText('No matches')).toBeInTheDocument()
  })

  it('announces the suggestion count politely', () => {
    renderList(listProps())

    expect(screen.getByText('4 suggestions')).toBeInTheDocument()
  })

  it('shows the Investigators loading and failed states while the other groups work', () => {
    const { unmount } = renderList(listProps({ targetsState: 'loading' }))
    expect(screen.getByText('Loading Investigators...')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Mr. Knott, Human NPC' })).toBeInTheDocument()
    unmount()

    renderList(listProps({ targetsState: 'failed' }))
    expect(screen.getByText("Couldn't load Investigators.")).toBeInTheDocument()
  })

  it('shows only This Scene with the hint on a bare "@"', () => {
    const scene = [harvey, knott, diary, door]
    renderList(
      listProps({
        candidates: [...scene, lucy, ring],
        shown: scene,
        options: scene.map((candidate) => new MentionMenuOption(candidate)),
      }),
    )

    expect(screen.getByText('Type to search the rest of the Campaign.')).toBeInTheDocument()
    expect(screen.queryByText('Rest of the Campaign')).not.toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Lucy Ward, Approved Investigator' })).not.toBeInTheDocument()
    expect(screen.getByText('4 suggestions')).toBeInTheDocument()
  })

  it('shows the rest of the Campaign after This Scene once typed, with group aria-labels', () => {
    const shown = [harvey, lucy, ring]
    renderList(
      listProps({
        matchingString: 'a',
        candidates: [harvey, knott, diary, door, lucy, ring],
        shown,
        options: shown.map((candidate) => new MentionMenuOption(candidate)),
      }),
    )

    expect(screen.getByText('Rest of the Campaign')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'This Scene: Investigators' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Rest of the Campaign: Investigators' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Rest of the Campaign: Items' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Lucy Ward, Approved Investigator' })).toBeInTheDocument()
    expect(screen.getByText('3 suggestions')).toBeInTheDocument()
  })

  it('renders the options in rendered order, so keyboard navigation follows the rows', () => {
    const shown = [harvey, lucy, ring]
    const props = listProps({
      matchingString: 'a',
      candidates: [harvey, knott, diary, door, lucy, ring],
      shown,
      options: shown.map((candidate) => new MentionMenuOption(candidate)),
    })
    renderList(props)

    expect(screen.getAllByRole('option').map((row) => row.getAttribute('id'))).toEqual(
      props.options.map((option) => `menu-${option.key}`),
    )
  })

  it('shows the empty Scene row with the hint when typed nothing matches there but the rest has rows', () => {
    renderList(
      listProps({
        candidates: [lucy, ring],
        shown: [],
        options: [],
      }),
    )

    expect(screen.getByText('Nothing in this Scene to mention yet.')).toBeInTheDocument()
    expect(screen.getByText('Type to search the rest of the Campaign.')).toBeInTheDocument()
  })

  it('shows the Scene no-match row when typed with a match only in the rest', () => {
    renderList(
      listProps({
        matchingString: 'lucy',
        candidates: [harvey, lucy],
        shown: [lucy],
        options: [new MentionMenuOption(lucy)],
      }),
    )

    expect(screen.getByText('No matches in this Scene.')).toBeInTheDocument()
    expect(screen.getByText('Rest of the Campaign')).toBeInTheDocument()
  })

  it('shows the rest loading and failed rows when typed while the targets load or failed', () => {
    const { unmount } = renderList(
      listProps({
        matchingString: 'w',
        candidates: [harvey, lucy],
        shown: [harvey],
        options: [new MentionMenuOption(harvey)],
        targetsState: 'loading',
      }),
    )

    expect(screen.getByText('Loading the rest of the Campaign...')).toBeInTheDocument()
    expect(screen.getByText('Rest of the Campaign')).toBeInTheDocument()
    unmount()

    renderList(
      listProps({
        matchingString: 'w',
        candidates: [harvey, lucy],
        shown: [harvey],
        options: [new MentionMenuOption(harvey)],
        targetsState: 'failed',
      }),
    )

    expect(screen.getByText("Couldn't load the rest of the Campaign.")).toBeInTheDocument()
  })

  it('marks the highlighted row selected and selects on click', () => {
    const onSelect = vi.fn()
    const onHighlight = vi.fn()
    renderList(listProps({ onSelect, onHighlight, selectedIndex: 1 }))

    const row = screen.getByRole('option', { name: 'Mr. Knott, Human NPC' })
    expect(row).toHaveAttribute('aria-selected', 'true')
    fireEvent.mouseDown(row)
    fireEvent.click(row)
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(onSelect.mock.calls[0]?.[0]).toBeInstanceOf(MentionMenuOption)

    fireEvent.mouseEnter(screen.getByRole('option', { name: 'Mr. Knott, Human NPC' }))
    expect(onHighlight).toHaveBeenCalledWith(1)
  })
})

describe('dismissal tracker', () => {
  it('suppresses the dismissed query until a new "@" is typed', () => {
    const tracker = createDismissalTracker()
    const dismissed = { leadOffset: 5, query: 'kno' }

    tracker.dismiss(dismissed)
    expect(tracker.isDismissed({ leadOffset: 5, query: 'kno' })).toBe(true)
    expect(tracker.isDismissed({ leadOffset: 5, query: 'knot' })).toBe(true)
    expect(tracker.isDismissed({ leadOffset: 9, query: '' })).toBe(false)
    expect(tracker.isDismissed({ leadOffset: 5, query: 'kno' })).toBe(false)
  })
})

describe('mention trigger function', () => {
  function triggerWith(text: string, selectInsideLink: boolean) {
    const editor = createTestEditor('sceneKeeperNotes')
    editor.update(
      () => {
        const root = $getRoot().clear()
        const paragraph = $createParagraphNode()
        const before = $createTextNode(selectInsideLink ? '' : text)
        paragraph.append(before)
        root.append(paragraph)
        before.select()
      },
      { discrete: true },
    )
    return { editor, trigger: createMentionTrigger(() => false) }
  }

  it('matches outside a link and refuses inside one', () => {
    const { editor, trigger } = triggerWith('Meet @kno', false)
    expect(trigger('Meet @kno', editor)?.matchingString).toBe('kno')

    const linked = createTestEditor('sceneKeeperNotes')
    linked.update(
      () => {
        const root = $getRoot().clear()
        const paragraph = $createParagraphNode()
        const link = $createLinkNode('https://example.com', { target: '_blank', rel: 'noopener noreferrer' })
        const text = $createTextNode('Meet @kno')
        link.append(text)
        paragraph.append(link)
        root.append(paragraph)
        text.select(9, 9)
      },
      { discrete: true },
    )
    expect(createMentionTrigger(() => false)('Meet @kno', linked)).toBeNull()
  })

  it('suppresses a dismissed trigger', () => {
    const { editor } = triggerWith('Meet @kno', false)
    const tracker = createDismissalTracker()
    tracker.dismiss({ leadOffset: 5, query: 'kno' })
    const trigger = createMentionTrigger((match) => tracker.isDismissed(match))

    expect(trigger('Meet @kno', editor)).toBeNull()
    expect(trigger('Meet @knox', editor)).toBeNull()
    expect(trigger('Meet @kno @', editor)?.matchingString).toBe('')
  })
})

describe('insertMentionCandidate', () => {
  it('replaces "@text" with the Mention chip and one space, with the caret after the space', () => {
    const editor = createTestEditor('sceneKeeperNotes')
    editor.update(
      () => {
        const root = $getRoot().clear()
        const paragraph = $createParagraphNode()
        const textNode = $createTextNode('@kno')
        paragraph.append(textNode)
        root.append(paragraph)
        insertMentionCandidate(knott, textNode)
      },
      { discrete: true },
    )

    const text = editor.getEditorState().read(() => $getRoot().getTextContent())
    expect(text).toBe('Mr. Knott ')
    const caret = editor.getEditorState().read(() => {
      const selection = $getSelection()
      if (!$isRangeSelection(selection)) {
        return null
      }
      return { text: selection.anchor.getNode().getTextContent(), offset: selection.anchor.offset }
    })
    expect(caret).toEqual({ text: ' ', offset: 1 })
  })
})

describe('mention menu placement', () => {
  it('portals the menu into the given anchor element instead of rendering in place', () => {
    const anchor = document.createElement('div')
    anchor.id = 'anchor'
    document.body.append(anchor)
    const { container } = render(
      <div id="editor">
        <MentionMenuPortal anchorElementRef={{ current: anchor }}>
          <p>menu</p>
        </MentionMenuPortal>
      </div>,
    )

    expect(anchor).toContainElement(screen.getByText('menu'))
    expect(container.querySelector('#editor')).not.toContainElement(screen.getByText('menu'))
    anchor.remove()
  })

  it('renders nothing while the anchor is unset', () => {
    render(
      <MentionMenuPortal anchorElementRef={{ current: null }}>
        <p>menu</p>
      </MentionMenuPortal>,
    )

    expect(screen.queryByText('menu')).not.toBeInTheDocument()
  })
})

describe('toolbar Mention button', () => {
  it('inserts "@" with a leading space when the caret follows text', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(
      <div>
        <span id="label">Keeper notes</span>
        <RichTextEditor id="notes" labelledBy="label" initialValue={null} onChange={onChange} profile="sceneKeeperNotes" />
      </div>,
    )
    const editable = screen.getByRole('textbox', { name: 'Keeper notes' }) as HTMLElement & { __lexicalEditor?: unknown }
    const editor = editable.__lexicalEditor as LexicalEditor
    editor.update(
      () => {
        const root = $getRoot().clear()
        const paragraph = $createParagraphNode()
        const textNode = $createTextNode('Meet')
        paragraph.append(textNode)
        root.append(paragraph)
        textNode.select(4, 4)
      },
      { discrete: true },
    )

    await user.click(screen.getByRole('button', { name: 'Mention' }))

    expect(editable.textContent).toContain('Meet @')
  })

  it('is unavailable inside a web link', async () => {
    const onChange = vi.fn()
    render(
      <div>
        <span id="label">Keeper notes</span>
        <RichTextEditor id="notes" labelledBy="label" initialValue={null} onChange={onChange} profile="sceneKeeperNotes" />
      </div>,
    )
    expect(screen.getByRole('button', { name: 'Mention' })).not.toHaveAttribute('aria-disabled')
    const editable = screen.getByRole('textbox', { name: 'Keeper notes' }) as HTMLElement & { __lexicalEditor?: LexicalEditor }
    const editor = editable.__lexicalEditor as LexicalEditor
    editor.update(
      () => {
        const root = $getRoot().clear()
        const paragraph = $createParagraphNode()
        const link = $createLinkNode('https://example.com', { target: '_blank', rel: 'noopener noreferrer' })
        const text = $createTextNode('cellar')
        link.append(text)
        paragraph.append(link)
        root.append(paragraph)
        text.select(3, 3)
      },
      { discrete: true },
    )

    expect(await screen.findByRole('button', { name: 'Mention (not available in a link)' })).toHaveAttribute('aria-disabled', 'true')
  })
})
