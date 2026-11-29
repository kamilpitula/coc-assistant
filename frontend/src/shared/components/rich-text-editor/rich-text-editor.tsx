import {
  $createTextNode,
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  $isTextNode,
  type LexicalEditor,
  type RangeSelection,
} from 'lexical'
import { LexicalComposer } from '@lexical/react/LexicalComposer'
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
import { ContentEditable } from '@lexical/react/LexicalContentEditable'
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary'
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin'
import { LinkPlugin } from '@lexical/react/LexicalLinkPlugin'
import { ListPlugin } from '@lexical/react/LexicalListPlugin'
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin'
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin'
import { useEffect, useState, type ReactNode, type Ref } from 'react'

import { RichTextLinkDialog } from '@/shared/components/rich-text-link-dialog/rich-text-link-dialog'
import { RichTextToolbar, type ToolbarButton } from '@/shared/components/rich-text-toolbar/rich-text-toolbar'
import {
  isAllowedLinkUrl,
  isEmptyRichText,
  RICH_TEXT_LINK_REL,
  RICH_TEXT_LINK_TARGET,
  richTextEditorNodes,
  RICH_TEXT_THEME,
  type RichTextProfile,
} from '@/shared/services/richText'
import { registerRichTextNormalization } from '@/shared/services/richTextNormalization'
import {
  $readSelectedLinkUrl,
  $readToolbarState,
  applyLink,
  applyToolbarAction,
  EMPTY_TOOLBAR_STATE,
  type ToolbarState,
} from '@/shared/services/richTextToolbar'
import type { RichTextDocument } from '@/shared/types/RichText'

const LINK_ATTRIBUTES = { target: RICH_TEXT_LINK_TARGET, rel: RICH_TEXT_LINK_REL }

interface RichTextEditorProps {
  /** The id of the editable area, for the label's `htmlFor`-like wiring and tests. */
  id: string
  /** A ref to the editable area, for moving focus into the editor. */
  editorRef?: Ref<HTMLDivElement>
  /** The id of the visible label that names the editable area. */
  labelledBy: string
  /** The ids of the hint and any error, in reading order. */
  describedBy?: string
  invalid?: boolean
  /** The document to start from; null for none. The editor is uncontrolled after that. */
  initialValue: RichTextDocument | null
  /** Called after each content change (not selection changes) with the document, or null when it is empty. */
  onChange: (value: RichTextDocument | null) => void
  /** The rich-text profile: only Scene Keeper notes author Mentions (default 'standard'). */
  profile?: RichTextProfile
  /** Plugins inside the composer, such as the Mention typeahead for Scene Keeper notes. */
  mentionMenu?: ReactNode
}

function NormalizationPlugin({ profile }: { profile: RichTextProfile }) {
  const [editor] = useLexicalComposerContext()
  useEffect(() => registerRichTextNormalization(editor, profile), [editor, profile])
  return null
}

/** The character before the caret, or null at the start of the text. */
function charBeforeCaret(selection: RangeSelection): string | null {
  const node = selection.anchor.getNode()
  if ($isTextNode(node)) {
    const text = node.getTextContent()
    if (selection.anchor.offset > 0) {
      return text[selection.anchor.offset - 1] ?? null
    }
    const previous = node.getPreviousSibling()
    if ($isTextNode(previous)) {
      const previousText = previous.getTextContent()
      return previousText[previousText.length - 1] ?? null
    }
    return null
  }
  if ($isElementNode(node)) {
    const child = node.getChildren()[selection.anchor.offset - 1]
    if ($isTextNode(child)) {
      const text = child.getTextContent()
      return text[text.length - 1] ?? null
    }
  }
  return null
}

/** Inserts "@" at the caret for the Mention menu, with a leading space unless one (or the start) precedes it. */
function insertMentionTrigger(editor: LexicalEditor): void {
  editor.update(() => {
    const selection = $getSelection()
    if (!$isRangeSelection(selection)) {
      return
    }
    if (!selection.isCollapsed()) {
      const end = selection.isBackward() ? selection.anchor : selection.focus
      selection.anchor.set(end.key, end.offset, end.type)
    }
    const before = charBeforeCaret(selection)
    selection.insertNodes([$createTextNode(`${before !== null && before !== ' ' ? ' ' : ''}@`)])
  })
}

function ToolbarPlugin({ profile }: { profile: RichTextProfile }) {
  const [editor] = useLexicalComposerContext()
  const [state, setState] = useState<ToolbarState>(EMPTY_TOOLBAR_STATE)
  const [dialog, setDialog] = useState<{ open: boolean; url: string | null }>({ open: false, url: null })

  useEffect(
    () =>
      editor.registerUpdateListener(({ editorState }) => {
        const next = editorState.read($readToolbarState)
        setState((previous) => (JSON.stringify(previous) === JSON.stringify(next) ? previous : next))
      }),
    [editor],
  )

  const press = (button: ToolbarButton) => {
    if (button === 'link') {
      openLinkDialog()
      return
    }
    if (button === 'mention') {
      if (!state.link) {
        insertMentionTrigger(editor)
      }
      return
    }
    applyToolbarAction(editor, button, state)
  }

  const openLinkDialog = () => {
    setDialog({ open: true, url: editor.getEditorState().read($readSelectedLinkUrl) })
  }
  const close = () => setDialog((previous) => ({ ...previous, open: false }))
  const finish = (url: string | null) => {
    close()
    editor.focus(() => applyLink(editor, url))
  }

  return (
    <>
      <RichTextToolbar state={state} onAction={press} showMention={profile === 'sceneKeeperNotes'} />
      <RichTextLinkDialog
        open={dialog.open}
        editingUrl={dialog.url}
        onSave={finish}
        onRemove={() => finish(null)}
        onClose={close}
        onCloseFocus={() => editor.focus()}
      />
    </>
  )
}

/**
 * The Lexical rich-text editor for Keeper notes (specs/scenario-preparation/ux.md section 15): a toolbar above an
 * editable area limited to the allowed nodes. Tab and Shift+Tab leave the editor (SP-A11Y-14), because no tab or
 * indentation plugin is registered.
 */
export function RichTextEditor({ id, editorRef, labelledBy, describedBy, invalid, initialValue, onChange, profile = 'standard', mentionMenu }: RichTextEditorProps) {
  const [initialConfig] = useState(() => ({
    namespace: 'rich-text-editor',
    nodes: [...richTextEditorNodes(profile)],
    theme: RICH_TEXT_THEME,
    editorState: initialValue ? JSON.stringify(initialValue) : undefined,
    onError: (error: Error) => {
      throw error
    },
  }))

  return (
    <LexicalComposer initialConfig={initialConfig}>
      <div className="rounded-md border border-input shadow-sm focus-within:ring-2 focus-within:ring-ring aria-[invalid=true]:border-destructive" aria-invalid={invalid ? true : undefined}>
        <ToolbarPlugin profile={profile} />
        <RichTextPlugin
          contentEditable={
            <ContentEditable
              ref={editorRef}
              id={id}
              aria-labelledby={labelledBy}
              aria-describedby={describedBy}
              aria-invalid={invalid ? true : undefined}
              aria-multiline={true}
              className="min-h-48 max-w-full px-3 py-2 text-sm break-words outline-none"
            />
          }
          ErrorBoundary={LexicalErrorBoundary}
        />
      </div>
      <HistoryPlugin />
      <ListPlugin />
      <LinkPlugin validateUrl={isAllowedLinkUrl} attributes={LINK_ATTRIBUTES} />
      <NormalizationPlugin profile={profile} />
      {mentionMenu}
      <OnChangePlugin
        ignoreSelectionChange
        onChange={(editorState) => {
          const document = editorState.toJSON() as unknown as RichTextDocument
          onChange(isEmptyRichText(document) ? null : document)
        }}
      />
    </LexicalComposer>
  )
}
