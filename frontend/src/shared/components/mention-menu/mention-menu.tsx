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

import { visibleMentionCandidates } from '@/shared/components/mention-menu/mention-menu-filter'
import { mentionMenuNotices, type MentionSceneNotice, type MentionTargetsState } from '@/shared/components/mention-menu/mention-menu-notices'
import type { MentionCandidate } from '@/shared/components/mention-menu/mention-candidate'
import { insertMentionCandidate, MentionMenuOption } from '@/shared/components/mention-menu/mention-menu-option'
import { createDismissalTracker, createMentionTrigger, mentionTriggerMatch } from '@/shared/components/mention-menu/mention-trigger'
import { cn } from '@/shared/components/utils'

const TYPE_ICONS: Record<MentionCandidate['targetType'], LucideIcon> = {
  Investigator: UserRound,
  HumanNpc: VenetianMask,
  MythosCreature: Skull,
  Item: Package,
  Handout: FileText,
}

interface MentionMenuProps {
  /** This Scene's and the rest of the Campaign's Mention material, in menu order. */
  candidates: MentionCandidate[]
  targetsState: MentionTargetsState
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
 * The "@" typeahead for this Scene's material and the rest of the Campaign (specs/mentions/ux.md section 4): a grouped
 * menu under the caret that inserts a Mention chip. Typing "@" at a word start opens it; it never opens inside a web
 * link. Escape closes it and leaves the typed text, and it stays closed until a new "@" is typed.
 */
export function MentionMenu({ candidates, targetsState }: MentionMenuProps) {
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
    return visibleMentionCandidates(candidates, query).map((candidate) => new MentionMenuOption(candidate))
  }, [candidates, query])

  const shown = useMemo(() => (query === null ? [] : visibleMentionCandidates(candidates, query)), [candidates, query])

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
          shown={shown}
          targetsState={targetsState}
          options={options}
          selectedIndex={selectedIndex}
          onHighlight={setHighlightedIndex}
          onSelect={selectOptionAndCleanUp}
        />
      </MentionMenuPortal>
    ),
    [candidates, menuId, options, shown, targetsState],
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

interface MentionMenuSubheading {
  subheading: string
  rows: MentionCandidate[]
}

/** Consecutive rows sharing a subheading, in candidate order (specs/mentions/ux.md section 4.2, Structure). */
function runsBySubheading(rows: MentionCandidate[]): MentionMenuSubheading[] {
  const runs: MentionMenuSubheading[] = []
  for (const row of rows) {
    const last = runs[runs.length - 1]
    if (last !== undefined && last.subheading === row.subheading) {
      last.rows.push(row)
    } else {
      runs.push({ subheading: row.subheading, rows: [row] })
    }
  }
  return runs
}

/** The polite live-region text counting both groups (MEN-A11Y-4). */
function liveRegionText(count: number): string {
  if (count === 0) {
    return 'No matches'
  }
  return `${count} ${count === 1 ? 'suggestion' : 'suggestions'}`
}

/** The row under This Scene for its notice, if any. */
function sceneNoticeRow(notice: MentionSceneNotice): ReactNode {
  switch (notice) {
    case 'empty':
      return <p className="px-2 py-2 text-sm text-muted-foreground">Nothing in this Scene to mention yet.</p>
    case 'allEmpty':
      return <p className="px-2 py-2 text-sm text-muted-foreground">Nothing to mention yet.</p>
    case 'noMatch':
      return <p className="px-2 py-2 text-sm text-muted-foreground">No matches in this Scene.</p>
    case null:
      return null
  }
}

/** The row under the Rest heading for its notice, if any. */
function restNoticeRow(notice: 'loading' | 'failed' | null): ReactNode {
  switch (notice) {
    case 'loading':
      return <p className="px-2 py-2 text-sm text-muted-foreground">Loading the rest of the Campaign...</p>
    case 'failed':
      return <p className="px-2 py-2 text-sm text-muted-foreground">Couldn&apos;t load the rest of the Campaign.</p>
    case null:
      return null
  }
}

/** The row in the Investigators subheading while the targets load or after they failed, if any. */
function investigatorsStateRow(notice: 'loading' | 'failed' | null): ReactNode {
  switch (notice) {
    case 'loading':
      return <p className="px-2 py-2 text-sm text-muted-foreground">Loading Investigators...</p>
    case 'failed':
      return <p className="px-2 py-2 text-sm text-muted-foreground">Couldn&apos;t load Investigators.</p>
    case null:
      return undefined
  }
}

function showInvestigatorsGroup(rows: MentionCandidate[], notice: 'loading' | 'failed' | null): boolean {
  return rows.length > 0 || notice !== null
}

interface MentionMenuListProps {
  menuId: string
  matchingString: string
  /** All candidates before filtering, so the hint knows whether the rest has rows. */
  candidates: MentionCandidate[]
  /** The visible rows in rendered order: exactly the plugin's options, in the same order. */
  shown: MentionCandidate[]
  targetsState: MentionTargetsState
  options: MentionMenuOption[]
  selectedIndex: number | null
  onHighlight: (index: number) => void
  onSelect: (option: MentionMenuOption) => void
}

/** The grouped menu body: "This Scene" with type subheadings, then "Rest of the Campaign" once typed. */
export function MentionMenuList({
  menuId,
  matchingString,
  candidates,
  shown,
  targetsState,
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
  const notices = mentionMenuNotices({
    sceneShown: shown.filter((candidate) => candidate.group === 'scene').length,
    restShown: shown.filter((candidate) => candidate.group === 'campaign').length,
    restTotal: candidates.filter((candidate) => candidate.group === 'campaign').length,
    query: matchingString,
    targetsState,
  })
  const sceneInvestigators = shown.filter((candidate) => candidate.group === 'scene' && candidate.targetType === 'Investigator')
  const sceneRuns = runsBySubheading(shown.filter((candidate) => candidate.group === 'scene' && candidate.targetType !== 'Investigator'))
  const restRuns = runsBySubheading(shown.filter((candidate) => candidate.group === 'campaign'))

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
      {showInvestigatorsGroup(sceneInvestigators, notices.investigatorsNotice) && (
        <MentionMenuGroup
          menuId={menuId}
          label="This Scene: Investigators"
          title="Investigators"
          candidates={sceneInvestigators}
          byKey={byKey}
          selectedIndex={selectedIndex}
          onHighlight={onHighlight}
          onSelect={onSelect}
          stateRow={investigatorsStateRow(notices.investigatorsNotice)}
        />
      )}
      {sceneRuns.map((run) => (
        <MentionMenuGroup
          key={`scene:${run.subheading}`}
          menuId={menuId}
          label={`This Scene: ${run.subheading}`}
          title={run.subheading}
          candidates={run.rows}
          byKey={byKey}
          selectedIndex={selectedIndex}
          onHighlight={onHighlight}
          onSelect={onSelect}
        />
      ))}
      {sceneNoticeRow(notices.sceneNotice)}
      {notices.hintVisible && (
        <p className="px-2 py-2 text-sm text-muted-foreground">Type to search the rest of the Campaign.</p>
      )}
      {notices.restVisible && (
        <>
          <div aria-hidden="true" className="px-2 py-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Rest of the Campaign
          </div>
          {restNoticeRow(notices.restNotice)}
          {restRuns.map((run) => (
            <MentionMenuGroup
              key={`campaign:${run.subheading}`}
              menuId={menuId}
              label={`Rest of the Campaign: ${run.subheading}`}
              title={run.subheading}
              candidates={run.rows}
              byKey={byKey}
              selectedIndex={selectedIndex}
              onHighlight={onHighlight}
              onSelect={onSelect}
            />
          ))}
        </>
      )}
      {notices.noMatchesVisible && (
        <p className="px-2 py-2 text-sm text-muted-foreground">No matches.</p>
      )}
      <div role="status" aria-live="polite" className="sr-only">
        {liveRegionText(shown.length)}
      </div>
    </div>
  )
}

interface MentionMenuGroupProps {
  menuId: string
  /** The accessible name, carrying the group as well as the subheading (MEN-A11Y-1). */
  label: string
  title: string
  candidates: MentionCandidate[]
  byKey: ReadonlyMap<string, { option: MentionMenuOption; index: number }>
  selectedIndex: number | null
  onHighlight: (index: number) => void
  onSelect: (option: MentionMenuOption) => void
  stateRow?: ReactNode
}

function MentionMenuGroup({ menuId, label, title, candidates, byKey, selectedIndex, onHighlight, onSelect, stateRow }: MentionMenuGroupProps) {
  if (candidates.length === 0 && stateRow === undefined) {
    return null
  }
  return (
    <div role="group" aria-label={label}>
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
