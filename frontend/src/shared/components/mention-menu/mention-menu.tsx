import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
import { LexicalTypeaheadMenuPlugin, type MenuRenderFn } from '@lexical/react/LexicalTypeaheadMenuPlugin'
import {
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_HIGH,
  KEY_ESCAPE_COMMAND,
  type LexicalEditor,
  type TextNode,
} from 'lexical'
import { FileText, Package, Skull, UserRound, VenetianMask, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useState, type ReactNode, type RefObject } from 'react'

import { createPortal } from 'react-dom'

import type { MentionCandidate } from '@/shared/components/mention-menu/mention-candidate'
import { insertMentionCandidate, MentionMenuOption } from '@/shared/components/mention-menu/mention-menu-option'
import { createDismissalTracker, createMentionTrigger, mentionTriggerMatch } from '@/shared/components/mention-menu/mention-trigger'
import { cn } from '@/shared/components/utils'

/** The Investigator names behind the Investigators subheading: ready, still loading, or failed to load. */
export type MentionInvestigatorsState = 'ready' | 'loading' | 'failed'

const GROUP_ORDER: Array<{ key: string; title: string; types: ReadonlyArray<MentionCandidate['targetType']> }> = [
  { key: 'investigators', title: 'Investigators', types: ['Investigator'] },
  { key: 'entities', title: 'Non-Player Entities', types: ['HumanNpc', 'MythosCreature'] },
  { key: 'items', title: 'Items', types: ['Item'] },
  { key: 'handouts', title: 'Handouts', types: ['Handout'] },
]

const TYPE_ICONS: Record<MentionCandidate['targetType'], LucideIcon> = {
  Investigator: UserRound,
  HumanNpc: VenetianMask,
  MythosCreature: Skull,
  Item: Package,
  Handout: FileText,
}

interface MentionMenuProps {
  /** This Scene's Mention material, in menu order. */
  candidates: MentionCandidate[]
  investigatorsState: MentionInvestigatorsState
}

function textBeforeCaret(editor: LexicalEditor): string | null {
  return editor.getEditorState().read(() => {
    const selection = $getSelection()
    if (!$isRangeSelection(selection) || !selection.isCollapsed()) {
      return null
    }
    return selection.anchor.getNode().getTextContent().slice(0, selection.anchor.offset)
  })
}

/**
 * The "@" typeahead for this Scene's material (specs/mentions/ux.md section 4): a grouped menu under the caret that
 * inserts a Mention chip. Typing "@" at a word start opens it; it never opens inside a web link. Escape closes it and
 * leaves the typed text, and it stays closed until a new "@" is typed.
 */
export function MentionMenu({ candidates, investigatorsState }: MentionMenuProps) {
  const [editor] = useLexicalComposerContext()
  const [query, setQuery] = useState<string | null>(null)
  const menuId = useId()

  const tracker = useMemo(() => createDismissalTracker(), [])
  const triggerFn = useMemo(() => createMentionTrigger((match) => tracker.isDismissed(match)), [tracker])

  useEffect(
    () =>
      editor.registerCommand(
        KEY_ESCAPE_COMMAND,
        () => {
          const text = textBeforeCaret(editor)
          const match = text === null ? null : mentionTriggerMatch(text)
          tracker.dismiss(match === null ? null : { leadOffset: match.leadOffset, query: match.matchingString })
          return false
        },
        COMMAND_PRIORITY_HIGH,
      ),
    [editor, tracker],
  )

  const options = useMemo(() => {
    if (query === null) {
      return []
    }
    const lowered = query.toLowerCase()
    return candidates
      .filter((candidate) => candidate.name.toLowerCase().includes(lowered))
      .map((candidate) => new MentionMenuOption(candidate))
  }, [candidates, query])

  const onSelectOption = useCallback(
    (option: MentionMenuOption, nodeToReplace: TextNode | null, closeMenu: () => void) => {
      closeMenu()
      editor.update(() => {
        insertMentionCandidate(option.candidate, nodeToReplace)
      })
    },
    [editor],
  )

  useEffect(() => {
    const element = editor.getRootElement()
    if (element === null) {
      return
    }
    if (query === null) {
      element.removeAttribute('aria-expanded')
      element.removeAttribute('aria-controls')
      element.removeAttribute('aria-activedescendant')
      return
    }
    element.setAttribute('aria-expanded', 'true')
    element.setAttribute('aria-controls', menuId)
  }, [editor, menuId, query])

  const renderMenu: MenuRenderFn<MentionMenuOption> = useCallback(
    (anchorElementRef, { selectedIndex, selectOptionAndCleanUp, setHighlightedIndex }, matchingString) => (
      <MentionMenuPortal anchorElementRef={anchorElementRef}>
        <MentionMenuList
          menuId={menuId}
          matchingString={matchingString}
          candidates={candidates}
          investigatorsState={investigatorsState}
          options={options}
          selectedIndex={selectedIndex}
          onHighlight={setHighlightedIndex}
          onSelect={selectOptionAndCleanUp}
        />
      </MentionMenuPortal>
    ),
    [candidates, investigatorsState, menuId, options],
  )

  return (
    <LexicalTypeaheadMenuPlugin
      onQueryChange={setQuery}
      onSelectOption={onSelectOption}
      triggerFn={triggerFn}
      options={options}
      menuRenderFn={renderMenu}
      preselectFirstItem
    />
  )
}

function optionId(menuId: string, option: MentionMenuOption): string {
  return `${menuId}-${option.key}`
}

/**
 * Renders the menu into the plugin's positioned anchor element at the caret, instead of in place inside the editor.
 * The plugin positions that container under the caret and flips it above when there is no room.
 */
export function MentionMenuPortal({
  anchorElementRef,
  children,
}: {
  anchorElementRef: RefObject<HTMLElement | null>
  children: ReactNode
}) {
  const [target, setTarget] = useState<HTMLElement | null>(null)
  useEffect(() => {
    setTarget(anchorElementRef.current)
  }, [anchorElementRef])
  return target === null ? null : createPortal(children, target)
}

interface MentionMenuListProps {
  menuId: string
  matchingString: string
  candidates: MentionCandidate[]
  investigatorsState: MentionInvestigatorsState
  options: MentionMenuOption[]
  selectedIndex: number | null
  onHighlight: (index: number) => void
  onSelect: (option: MentionMenuOption) => void
}

/** The grouped menu body: "This Scene" with type subheadings, rows at least 40px tall, and state rows. */
export function MentionMenuList({
  menuId,
  matchingString,
  candidates,
  investigatorsState,
  options,
  selectedIndex,
  onHighlight,
  onSelect,
}: MentionMenuListProps) {
  const [editor] = useLexicalComposerContext()
  // The editor names the highlighted option while the menu is open (MEN-A11Y-1): focus stays in the editor throughout.
  useEffect(() => {
    const element = editor.getRootElement()
    if (element === null) {
      return
    }
    const option = selectedIndex === null ? undefined : options[selectedIndex]
    if (option === undefined) {
      element.removeAttribute('aria-activedescendant')
    } else {
      element.setAttribute('aria-activedescendant', optionId(menuId, option))
    }
  }, [editor, menuId, options, selectedIndex])
  const byKey = useMemo(() => new Map(options.map((option, index) => [option.key, { option, index }])), [options])
  const shown = useMemo(
    () => candidates.filter((candidate) => candidate.name.toLowerCase().includes(matchingString.toLowerCase())),
    [candidates, matchingString],
  )
  const liveText = shown.length === 0 ? 'No matches' : `${shown.length} ${shown.length === 1 ? 'suggestion' : 'suggestions'}`
  const empty = candidates.length === 0 && investigatorsState === 'ready'

  return (
    <div
      role="listbox"
      aria-label="Mention suggestions"
      id={menuId}
      className="max-h-80 w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
    >
      <div aria-hidden="true" className="px-2 py-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        This Scene
      </div>
      {empty ? (
        <p className="px-2 py-2 text-sm text-muted-foreground">Nothing in this Scene to mention yet.</p>
      ) : (
        <>
          {GROUP_ORDER.map((group) => (
            <MentionMenuGroup
              key={group.key}
              menuId={menuId}
              title={group.title}
              candidates={shown.filter((candidate) => group.types.includes(candidate.targetType))}
              byKey={byKey}
              selectedIndex={selectedIndex}
              onHighlight={onHighlight}
              onSelect={onSelect}
              stateRow={
                group.key === 'investigators' && investigatorsState !== 'ready' ? (
                  <p className="px-2 py-2 text-sm text-muted-foreground">
                    {investigatorsState === 'loading' ? 'Loading Investigators...' : "Couldn't load Investigators."}
                  </p>
                ) : undefined
              }
            />
          ))}
          {shown.length === 0 && (
            <p className="px-2 py-2 text-sm text-muted-foreground">No matches in this Scene.</p>
          )}
        </>
      )}
      <div role="status" aria-live="polite" className="sr-only">
        {liveText}
      </div>
    </div>
  )
}

interface MentionMenuGroupProps {
  menuId: string
  title: string
  candidates: MentionCandidate[]
  byKey: ReadonlyMap<string, { option: MentionMenuOption; index: number }>
  selectedIndex: number | null
  onHighlight: (index: number) => void
  onSelect: (option: MentionMenuOption) => void
  stateRow?: ReactNode
}

function MentionMenuGroup({ menuId, title, candidates, byKey, selectedIndex, onHighlight, onSelect, stateRow }: MentionMenuGroupProps) {
  if (candidates.length === 0 && stateRow === undefined) {
    return null
  }
  return (
    <div role="group" aria-label={title}>
      <div aria-hidden="true" className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">
        {title}
      </div>
      {candidates.map((candidate) => {
        const entry = byKey.get(candidate.key)
        if (entry === undefined) {
          return null
        }
        const { option, index } = entry
        const selected = index === selectedIndex
        const Icon = TYPE_ICONS[candidate.targetType]
        return (
          <div
            key={option.key}
            role="option"
            id={optionId(menuId, option)}
            aria-selected={selected}
            aria-label={`${candidate.name}, ${candidate.detail}`}
            tabIndex={-1}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onSelect(option)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onSelect(option)
              }
            }}
            onMouseEnter={() => onHighlight(index)}
            className={cn(
              'flex min-h-10 cursor-pointer items-center gap-2 rounded-sm border-l-4 border-transparent px-2 py-1.5',
              selected && 'border-primary bg-accent',
            )}
          >
            <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm">{candidate.name}</span>
              <span className="truncate text-xs text-muted-foreground">{candidate.detail}</span>
            </span>
          </div>
        )
      })}
      {stateRow}
    </div>
  )
}
