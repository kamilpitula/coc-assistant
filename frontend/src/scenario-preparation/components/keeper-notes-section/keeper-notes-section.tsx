import { useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react'

import { MentionSummary, type MentionSummaryMaterial } from '@/scenario-preparation/components/mention-summary/mention-summary'
import { useMentionTargets } from '@/scenario-preparation/hooks/useMentionTargets'
import { useKeeperNotesAutosave } from '@/scenario-preparation/hooks/useKeeperNotesAutosave'
import type { KeeperNotesSaveState } from '@/scenario-preparation/services/keeperNotesSave'
import { campaignMentionCandidates, sceneMentionCandidates, type MentionMaterial } from '@/scenario-preparation/services/mentionCandidates'
import { withResolvedMentionNames } from '@/scenario-preparation/services/mentionNames'
import type { KeeperNotesMention, NonPlayerEntityLink, SceneStatus } from '@/scenario-preparation/types/Scene'
import type { HandoutSummary } from '@/scenario-preparation/types/Handout'
import type { ItemLink } from '@/scenario-preparation/types/Item'
import { MentionNamesProvider } from '@/shared/components/mention-chip/mention-names-provider'
import { MentionOpeningProvider } from '@/shared/components/mention-chip/mention-opening-provider'
import { MentionSummaryProvider } from '@/shared/components/mention-chip/mention-summary-provider'
import type { MentionTarget } from '@/shared/components/mention-chip/mentionPage'
import type { OpenPanel } from '@/shared/components/side-panel/sidePanelParams'
import { MentionMenu } from '@/shared/components/mention-menu/mention-menu'
import type { MentionTargetsState } from '@/shared/components/mention-menu/mention-menu-notices'
import { isEmptyRichText } from '@/shared/services/richText'
import type { RichTextDocument } from '@/shared/types/RichText'
import { RichTextEditor } from '@/shared/components/rich-text-editor/rich-text-editor'
import { RichTextView } from '@/shared/components/rich-text-view/rich-text-view'
import { Alert } from '@/shared/components/ui/alert'
import { Button } from '@/shared/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/components/ui/collapsible'

/** This Scene's material for Mention insertion and chip resolution (specs/mentions/spec.md, Suggestions; spec.md, Resolution). */
export interface SceneMentionMaterial {
  status: SceneStatus
  investigatorsPresent: string[]
  nonPlayerEntityLinks: NonPlayerEntityLink[]
  itemLinks: ItemLink[]
  handouts: HandoutSummary[]
  keeperNotesMentions: KeeperNotesMention[]
}

function toMentionMaterial(sceneId: string, material: SceneMentionMaterial): MentionMaterial {
  return {
    sceneId,
    status: material.status,
    investigatorsPresent: material.investigatorsPresent,
    nonPlayerEntityLinks: material.nonPlayerEntityLinks,
    itemLinks: material.itemLinks,
    handouts: material.handouts,
  }
}

/** The visible save status for each autosave state (specs/scenario-preparation/ux.md section 73.2). */
function statusText(state: KeeperNotesSaveState): string {
  switch (state.status) {
    case 'pending':
    case 'saving':
      return 'Saving...'
    case 'saved':
      return 'All changes saved'
    case 'retrying':
      return "Couldn't save. Retrying..."
    case 'offline':
      return "You're offline. Your changes will save when you're back online."
    case 'conflict':
      return 'Not saved yet.'
    default:
      return ''
  }
}

/**
 * What the visually hidden live region announces (SP-A11Y-63): the retrying and offline states as they happen, and
 * "All changes saved" when the save recovers from retrying, offline, or conflict. The routine "Saving..." stays
 * silent. `recovered` latches because a confirming save passes through saving first, so the state just before it
 * never names what it recovered from.
 */
function announcementFor(state: KeeperNotesSaveState, recovered: boolean): string | null {
  if (state.status === 'retrying') {
    return "Couldn't save. Retrying..."
  }
  if (state.status === 'offline') {
    return "You're offline. Your changes will save when you're back online."
  }
  if (state.status === 'saved' && recovered) {
    return 'All changes saved'
  }
  return null
}

interface KeeperNotesSectionProps {
  campaignId: string
  scenarioId: string
  sceneId: string
  keeperNotes: RichTextDocument | null
  notesVersion: number
  /** This Scene's Mention material and resolved Mention names; without it the section edits plain rich text. */
  mentionMaterial?: SceneMentionMaterial
  /**
   * How Mention chips open their target on this host: the Active Scene passes its side-panel mapping and opener, any
   * other host passes nothing and chips link to their pages (specs/mentions/spec.md, Click).
   */
  mentionPanels?: MentionPanels
  /** Hides the reading state's Edit while the Scene page edits the title and location (ux.md section 14). */
  hideEdit?: boolean
  /**
   * Wraps the reading state in a Hide/Show Collapsible that starts open and stays open while editing
   * (specs/scene-play/ux.md section 25.1); without it the reading state has no trigger.
   */
  collapsible?: boolean
  /** Reports the unmount save outcome when the editor unmounts with something unsaved. */
  onLeave?: (saved: Promise<boolean>) => void
  /** Lets the Scene page finish an in-progress notes edit before it opens the title form (ux.md section 14). */
  sectionRef?: Ref<KeeperNotesSectionHandle>
}

/** How a host page opens a Mention from its Keeper notes: the Active Scene's side-panel mapping and opener. */
export interface MentionPanels {
  panelOf: (target: MentionTarget) => OpenPanel | null
  openPanel: (panel: OpenPanel, trigger: HTMLElement) => void
}

/** What the Scene page needs to finish the notes edit before it opens the title form. */
export interface KeeperNotesSectionHandle {
  /**
   * Returns the section to its reading state like Done, flushing a waiting save first. Resolves true once reading;
   * resolves false when the editor stays open (a failed, refused, conflicting, missing, or offline save).
   */
  finishEditing: () => Promise<boolean>
  /**
   * Sends a waiting change at once and resolves true once the latest editor content is confirmed, without leaving
   * editing; resolves false at once when nothing can be confirmed. The Finish flow uses this before finishing.
   */
  saveNow: () => Promise<boolean>
}

/** What the section needs to finish an in-progress edit from its handle. */
interface EditingKeeperNotesHandle {
  finishEditing: () => Promise<boolean>
  saveNow: () => Promise<boolean>
}

/**
 * A Scene's Keeper notes with "Edit", autosave, and "Done", in every Scene status (specs/scenario-preparation/ux.md
 * section 73). A live update refreshes the reading state but never replaces text being edited; saving names the
 * version the editor opened with, and a stale save offers the newer notes or keeps mine.
 */
export function KeeperNotesSection({ campaignId, scenarioId, sceneId, keeperNotes, notesVersion, mentionMaterial, mentionPanels, hideEdit = false, collapsible = false, onLeave, sectionRef }: KeeperNotesSectionProps) {
  const [editing, setEditing] = useState(false)
  const [returnedFromEdit, setReturnedFromEdit] = useState(false)
  const [open, setOpen] = useState(true)
  const editingRef = useRef<EditingKeeperNotesHandle | null>(null)

  // Reading has nothing to finish or save; an in-progress edit finishes through the editor below.
  useImperativeHandle(
    sectionRef,
    () => ({
      finishEditing: () => editingRef.current?.finishEditing() ?? Promise.resolve(true),
      saveNow: () => editingRef.current?.saveNow() ?? Promise.resolve(true),
    }),
    [],
  )

  const startEditing = () => {
    setReturnedFromEdit(false)
    setOpen(true)
    setEditing(true)
  }

  if (!editing) {
    if (!collapsible) {
      return (
        <ReadingKeeperNotes
          campaignId={campaignId}
          sceneId={sceneId}
          keeperNotes={keeperNotes}
          notesVersion={notesVersion}
          mentionMaterial={mentionMaterial}
          mentionPanels={mentionPanels}
          hideEdit={hideEdit}
          autoFocusEdit={returnedFromEdit}
          onEdit={startEditing}
        />
      )
    }
    return (
      <CollapsibleReadingKeeperNotes
        campaignId={campaignId}
        sceneId={sceneId}
        keeperNotes={keeperNotes}
        notesVersion={notesVersion}
        mentionMaterial={mentionMaterial}
        mentionPanels={mentionPanels}
        hideEdit={hideEdit}
        autoFocusEdit={returnedFromEdit}
        open={open}
        onOpenChange={setOpen}
        onEdit={startEditing}
      />
    )
  }

  return (
    <EditingKeeperNotes
      campaignId={campaignId}
      scenarioId={scenarioId}
      sceneId={sceneId}
      keeperNotes={keeperNotes}
      notesVersion={notesVersion}
      mentionMaterial={mentionMaterial}
      editorRef={editingRef}
      onLeave={onLeave}
      onDone={() => {
        setReturnedFromEdit(true)
        setEditing(false)
        setOpen(true)
      }}
    />
  )
}

/**
 * Run's reading state (specs/scene-play/ux.md section 25.1): the h2, then a wrapping group of the Hide/Show trigger
 * and Edit. Edit shows even while collapsed and opens the region; while editing the trigger is gone with the editor.
 */
function CollapsibleReadingKeeperNotes({
  campaignId,
  sceneId,
  keeperNotes,
  notesVersion,
  mentionMaterial,
  mentionPanels,
  hideEdit,
  autoFocusEdit,
  open,
  onOpenChange,
  onEdit,
}: {
  campaignId: string
  sceneId: string
  keeperNotes: RichTextDocument | null
  notesVersion: number
  mentionMaterial?: SceneMentionMaterial
  mentionPanels?: MentionPanels
  hideEdit: boolean
  autoFocusEdit: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  onEdit: () => void
}) {
  const headingId = useId()
  const editButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (autoFocusEdit && !hideEdit) {
      editButtonRef.current?.focus()
    }
  }, [autoFocusEdit, hideEdit])

  return (
    <Collapsible open={open} onOpenChange={onOpenChange} asChild>
      <section aria-labelledby={headingId} className="flex flex-col gap-2">
        <h2 id={headingId} className="text-lg font-semibold">
          Keeper notes
        </h2>
        <div className="flex flex-wrap gap-2">
          <CollapsibleTrigger asChild>
            <Button type="button" variant="outline" size="sm">
              {open ? 'Hide Keeper notes' : 'Show Keeper notes'}
            </Button>
          </CollapsibleTrigger>
          {!hideEdit && (
            <Button ref={editButtonRef} type="button" variant="outline" size="sm" aria-label="Edit Keeper notes" onClick={onEdit}>
              Edit
            </Button>
          )}
        </div>
        <CollapsibleContent>
          <ReadingKeeperNotesText campaignId={campaignId} sceneId={sceneId} keeperNotes={keeperNotes} notesVersion={notesVersion} mentionMaterial={mentionMaterial} mentionPanels={mentionPanels} />
        </CollapsibleContent>
      </section>
    </Collapsible>
  )
}

/**
 * The read-only notes or the empty text, shared by both reading layouts. The view remounts on a new version because
 * it renders its document once; keying only the view keeps the heading and buttons (and their focus) mounted while a
 * live update lands (SPL-UX-80).
 */
function ReadingKeeperNotesText({
  campaignId,
  sceneId,
  keeperNotes,
  notesVersion,
  mentionMaterial,
  mentionPanels,
}: {
  campaignId: string
  sceneId: string
  keeperNotes: RichTextDocument | null
  notesVersion: number
  mentionMaterial?: SceneMentionMaterial
  mentionPanels?: MentionPanels
}) {
  // The Mention summary for the chips below, from this Scene's material (PBI-MEN-004 design record D3). A render
  // function, not a component type, so a changing material never remounts the card.
  const renderSummary = useCallback(
    (target: MentionTarget) => {
      if (mentionMaterial === undefined) {
        return null
      }
      const material: MentionSummaryMaterial = {
        campaignId,
        sceneId,
        status: mentionMaterial.status,
        investigatorsPresent: mentionMaterial.investigatorsPresent,
        nonPlayerEntityLinks: mentionMaterial.nonPlayerEntityLinks,
        itemLinks: mentionMaterial.itemLinks,
        handouts: mentionMaterial.handouts,
      }
      return <MentionSummary target={target} material={material} />
    },
    [campaignId, sceneId, mentionMaterial],
  )
  if (keeperNotes === null || isEmptyRichText(keeperNotes)) {
    return <p className="text-sm text-muted-foreground">No Keeper notes yet.</p>
  }
  const view = (
    <RichTextView
      key={notesVersion}
      document={keeperNotes}
      profile={mentionMaterial === undefined ? 'standard' : 'sceneKeeperNotes'}
    />
  )
  return (
    <MentionNamesProvider mentions={mentionMaterial?.keeperNotesMentions ?? []}>
      {mentionMaterial === undefined ? (
        view
      ) : (
        <MentionOpeningProvider
          opening={{ campaignId, from: mentionPanels === undefined ? undefined : 'active-scene', ...mentionPanels }}
        >
          <MentionSummaryProvider summary={{ render: renderSummary }}>{view}</MentionSummaryProvider>
        </MentionOpeningProvider>
      )}
    </MentionNamesProvider>
  )
}

function ReadingKeeperNotes({
  campaignId,
  sceneId,
  keeperNotes,
  notesVersion,
  mentionMaterial,
  mentionPanels,
  hideEdit,
  autoFocusEdit,
  onEdit,
}: {
  campaignId: string
  sceneId: string
  keeperNotes: RichTextDocument | null
  notesVersion: number
  mentionMaterial?: SceneMentionMaterial
  mentionPanels?: MentionPanels
  hideEdit: boolean
  autoFocusEdit: boolean
  onEdit: () => void
}) {
  const headingId = useId()
  const editButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (autoFocusEdit && !hideEdit) {
      editButtonRef.current?.focus()
    }
  }, [autoFocusEdit, hideEdit])

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={headingId} className="text-lg font-semibold">
          Keeper notes
        </h2>
        {!hideEdit && (
          <Button ref={editButtonRef} type="button" variant="outline" size="sm" aria-label="Edit Keeper notes" onClick={onEdit}>
            Edit
          </Button>
        )}
      </div>
      <ReadingKeeperNotesText campaignId={campaignId} sceneId={sceneId} keeperNotes={keeperNotes} notesVersion={notesVersion} mentionMaterial={mentionMaterial} mentionPanels={mentionPanels} />
    </section>
  )
}

/** The Mention typeahead for the notes editor: this Scene's candidates first, then the rest of the Campaign. */
function MentionEditorMenu({ campaignId, sceneId, mentionMaterial }: { campaignId: string; sceneId: string; mentionMaterial: SceneMentionMaterial }) {
  const targetsQuery = useMentionTargets(campaignId, true)
  const targets = targetsQuery.data
  const investigatorNames = useMemo(
    () => new Map((targets?.investigators ?? []).map((investigator) => [investigator.id, investigator.name] as const)),
    [targets],
  )
  const sceneCandidates = useMemo(
    () => sceneMentionCandidates(toMentionMaterial(sceneId, mentionMaterial), investigatorNames),
    [mentionMaterial, sceneId, investigatorNames],
  )
  const candidates = useMemo(
    () =>
      targets === undefined || targets === null
        ? sceneCandidates
        : [...sceneCandidates, ...campaignMentionCandidates(targets, sceneCandidates)],
    [sceneCandidates, targets],
  )
  const failed = targetsQuery.isError || (targetsQuery.isSuccess && targets === null)
  const targetsState: MentionTargetsState =
    targets === undefined || targets === null ? (failed ? 'failed' : 'loading') : 'ready'
  return <MentionMenu candidates={candidates} targetsState={targetsState} />
}

function EditingKeeperNotes({
  campaignId,
  scenarioId,
  sceneId,
  keeperNotes,
  notesVersion,
  mentionMaterial,
  editorRef,
  onLeave,
  onDone,
}: KeeperNotesSectionProps & { editorRef: Ref<EditingKeeperNotesHandle>; onDone: () => void }) {
  const headingId = useId()
  const hintId = useId()
  const errorId = useId()
  const editorId = useId()
  const autosave = useKeeperNotesAutosave({ campaignId, scenarioId, sceneId, notesVersion, onLeave, onDone })
  const { state } = autosave
  useImperativeHandle(
    editorRef,
    () => ({
      finishEditing: () => autosave.finishEditing(),
      saveNow: () => autosave.saveNow(),
    }),
    [autosave],
  )
  // The editor starts from the notes at edit time and is remounted with the newer notes on reload. Mentions take the
  // current name as their last known name; this is not a change and saves nothing by itself.
  const [editorNotes, setEditorNotes] = useState(() =>
    withResolvedMentionNames(keeperNotes, mentionMaterial?.keeperNotesMentions ?? []),
  )
  const [editorKey, setEditorKey] = useState(0)
  const [announcement, setAnnouncement] = useState<string | null>(null)
  // Whether the current save recovers from retrying, offline, or conflict; only such a save is announced.
  const recoveredRef = useRef(false)
  const editorBoxRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    editorBoxRef.current?.focus()
    // Focus again when the editor remounts with reloaded notes.
  }, [editorKey])

  useEffect(() => {
    if (state.status === 'retrying' || state.status === 'offline' || state.status === 'conflict') {
      recoveredRef.current = true
    }
    const announced = announcementFor(state, recoveredRef.current)
    if (state.status === 'saved' && recoveredRef.current) {
      recoveredRef.current = false
    }
    if (announced) {
      setAnnouncement(announced)
    }
  }, [state])

  const reloadNewer = () => {
    if (state.status !== 'conflict') {
      return
    }
    setEditorNotes(state.serverNotes)
    setEditorKey((key) => key + 1)
    autosave.reloadServer()
  }

  const keepMine = () => {
    autosave.keepMine()
    editorBoxRef.current?.focus()
  }

  const describedBy = [hintId, autosave.tooLong ? errorId : undefined].filter(Boolean).join(' ') || undefined
  const conflict = state.status === 'conflict' ? state : null

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2 id={headingId} className="text-lg font-semibold">
        Keeper notes
      </h2>
      <p id={hintId} className="text-sm text-muted-foreground">
        {mentionMaterial === undefined
          ? 'Only you can read these. Changes save as you type.'
          : "Only you can read these. Changes save as you type. Type @ or select Mention to mention this Scene's material."}
      </p>
      <RichTextEditor
        key={editorKey}
        id={editorId}
        editorRef={editorBoxRef}
        labelledBy={headingId}
        describedBy={describedBy}
        invalid={autosave.tooLong}
        initialValue={editorNotes}
        onChange={autosave.edited}
        profile={mentionMaterial === undefined ? 'standard' : 'sceneKeeperNotes'}
        mentionMenu={
          mentionMaterial === undefined ? undefined : (
            <MentionEditorMenu campaignId={campaignId} sceneId={sceneId} mentionMaterial={mentionMaterial} />
          )
        }
      />
      {autosave.tooLong && (
        <p id={errorId} className="text-sm text-destructive">
          Keeper notes are too long. Shorten them and try again.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground empty:hidden">{autosave.tooLong ? '' : statusText(state)}</p>
        <Button type="button" size="sm" aria-disabled={state.status === 'saving'} onClick={autosave.requestDone}>
          Done
        </Button>
      </div>
      <p role="status" className="sr-only">
        {announcement ?? ''}
      </p>
      <SaveAlerts
        state={state}
        showDoneOfflineHint={autosave.showDoneOfflineHint}
        onRetry={autosave.retryNow}
        onReload={reloadNewer}
        onKeepMine={keepMine}
        conflict={conflict}
      />
    </section>
  )
}

function SaveAlerts({
  state,
  showDoneOfflineHint,
  onRetry,
  onReload,
  onKeepMine,
  conflict,
}: {
  state: KeeperNotesSaveState
  showDoneOfflineHint: boolean
  onRetry: () => void
  onReload: () => void
  onKeepMine: () => void
  conflict: Extract<KeeperNotesSaveState, { status: 'conflict' }> | null
}) {
  return (
    <>
      {state.status === 'failed' && (
        <Alert variant="destructive" role="alert">
          <p>Couldn&apos;t save your changes.</p>
          <Button type="button" variant="outline" size="sm" className="mt-2" onClick={onRetry}>
            Try again
          </Button>
        </Alert>
      )}
      {state.status === 'refused' && (
        <Alert variant="destructive" role="alert">
          These Keeper notes can&apos;t be saved. Shorten them or remove unsupported content.
        </Alert>
      )}
      {state.status === 'gone' && (
        <Alert variant="destructive" role="alert">
          We couldn&apos;t find this Scene any more. Copy anything you need.
        </Alert>
      )}
      {showDoneOfflineHint && (
        <Alert variant="warning" role="alert">
          Your changes aren&apos;t saved yet. Keep this page open until you&apos;re back online, then select Done.
        </Alert>
      )}
      {conflict && (
        <Alert variant="destructive" role="alert">
          <p className="font-medium">These Keeper notes were changed in another window.</p>
          <p className="mt-1">
            &quot;Reload newer notes&quot; replaces your unsaved changes. &quot;Keep mine&quot; saves your version over the newer one.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onReload}>
              Reload newer notes
            </Button>
            <Button type="button" size="sm" onClick={onKeepMine}>
              Keep mine
            </Button>
          </div>
        </Alert>
      )}
    </>
  )
}
