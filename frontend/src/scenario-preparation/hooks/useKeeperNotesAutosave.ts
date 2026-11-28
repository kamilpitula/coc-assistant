import { onlineManager, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'

import { useSaveKeeperNotes } from '@/scenario-preparation/hooks/useScenes'
import {
  applyKeeperNotesSaveEvent,
  initialKeeperNotesSave,
  type KeeperNotesSaveState,
} from '@/scenario-preparation/services/keeperNotesSave'
import {
  KeeperNotesConflictError,
  sceneQueryKeys,
  SceneNotFoundError,
  SceneValidationError,
  type SavedKeeperNotes,
} from '@/scenario-preparation/services/sceneApi'
import { useUnsavedChangesPrompt } from '@/shared/hooks/useUnsavedChangesPrompt'
import { RICH_TEXT_MAX_BYTES, richTextByteLength } from '@/shared/services/richText'
import type { Scene } from '@/scenario-preparation/types/Scene'
import type { RichTextDocument } from '@/shared/types/RichText'

/** A change counts once the editor reports a content change after it mounts, not by comparing JSON text. */
const DEBOUNCE_MS = 1000

/** A failed save retries after 2 seconds, then after 4 seconds: 3 attempts in all. */
const RETRY_DELAYS_MS = [2000, 4000]

interface UseKeeperNotesAutosaveArgs {
  campaignId: string
  scenarioId: string
  sceneId: string
  /** The notesVersion the editor opened with; confirmed saves advance it. */
  notesVersion: number
  /** Leaves the editing state once the notes are saved. */
  onDone: () => void
  /**
   * Reports the unmount save outcome when the editor unmounts with something unsaved, or a resolved false for content
   * that cannot be sent (offline, conflict, refused, too long).
   */
  onLeave?: (saved: Promise<boolean>) => void
}

function hasUnsavedChanges(state: KeeperNotesSaveState): boolean {
  return (
    state.status === 'pending' ||
    state.status === 'saving' ||
    state.status === 'retrying' ||
    state.status === 'failed' ||
    state.status === 'offline' ||
    state.status === 'conflict' ||
    state.status === 'refused'
  )
}

function isSendable(state: KeeperNotesSaveState): state is SendableState {
  return state.status === 'pending' || state.status === 'retrying' || state.status === 'failed'
}

/** A waiter for the latest editor content to be confirmed; a second waiter joins the same promise. */
function deferredSave(): { promise: Promise<boolean>; resolve: (saved: boolean) => void } {
  let resolve!: (saved: boolean) => void
  const promise = new Promise<boolean>((inner) => {
    resolve = inner
  })
  return { promise, resolve }
}

/** The editor's content fits the server's size limit. */
function fitsByteLimit(content: RichTextDocument | null): boolean {
  return content === null || richTextByteLength(content) <= RICH_TEXT_MAX_BYTES
}

/** The editor has nothing unsaved: saveNow confirms at once. */
function isConfirmedStatus(status: KeeperNotesSaveState['status']): boolean {
  return status === 'idle' || status === 'saved'
}

/** The editor cannot confirm: saveNow refuses at once and never sets the Done hint. */
function isUnconfirmedStatus(status: KeeperNotesSaveState['status']): boolean {
  return status === 'offline' || status === 'conflict' || status === 'refused' || status === 'gone'
}

/** The unmount save cannot send this content: offline, conflict, or refused. */
function isUnsentStatus(status: KeeperNotesSaveState['status']): status is 'offline' | 'conflict' | 'refused' {
  return status === 'offline' || status === 'conflict' || status === 'refused'
}

interface UnmountSend {
  /** Sends content with its version; the cache merge keeps it. */
  send: (content: RichTextDocument | null, version: number) => Promise<SavedKeeperNotes>
  /** The save in flight, with the content it carries. */
  inflight: { promise: Promise<SavedKeeperNotes>; content: RichTextDocument | null } | null
}

interface UnmountFlush extends UnmountSend {
  /** Reports the unmount save outcome, if anyone listens. */
  report: ((saved: Promise<boolean>) => void) | undefined
}

/** The in-flight save as the unmount outcome, chaining a change typed during it once with the confirmed version. */
function savingLeaveOutcome(
  current: Extract<KeeperNotesSaveState, { status: 'saving' }>,
  flush: UnmountSend,
): Promise<boolean> {
  const inflight = flush.inflight
  if (inflight === null || !current.resave) {
    return inflight === null ? Promise.resolve(false) : inflight.promise.then(() => true, () => false)
  }
  if (!fitsByteLimit(current.content)) {
    return Promise.resolve(false)
  }
  return inflight.promise.then(
    (saved) => flush.send(current.content, saved.notesVersion).then(() => true, () => false),
    () => false,
  )
}

/**
 * The unmount save as a promise, or null with nothing unsaved. A waiting change is sent once (the cache merge keeps
 * it); a change typed while a save is in flight chains on that save once. Content that cannot be sent (offline,
 * conflict, refused, too long) resolves false.
 */
function unmountSaveOutcome(current: KeeperNotesSaveState, flush: UnmountSend): Promise<boolean> | null {
  if (current.status === 'idle' || current.status === 'saved' || current.status === 'gone') {
    return null
  }
  if (!onlineManager.isOnline()) {
    return Promise.resolve(false)
  }
  if (current.status === 'saving') {
    return savingLeaveOutcome(current, flush)
  }
  if (isUnsentStatus(current.status) || !fitsByteLimit(current.content)) {
    return Promise.resolve(false)
  }
  return flush.send(current.content, current.baseVersion).then(
    () => true,
    () => false,
  )
}

/** Sends the unmount save and reports its outcome, if anyone listens. */
function reportUnmountSave(current: KeeperNotesSaveState, flush: UnmountFlush): void {
  const outcome = unmountSaveOutcome(current, flush)
  if (flush.report !== undefined && outcome !== null) {
    flush.report(outcome)
  }
}

type SendableState = Extract<KeeperNotesSaveState, { status: 'pending' | 'retrying' | 'failed' }>

/**
 * Autosaves the Keeper notes: one debounced save per change, two timed retries, offline waiting, and the
 * reload-or-keep conflict choice (specs/scenario-preparation/ux.md section 73.2 and 73.3). 400, 404, and 409 answers
 * surface at once and are never retried; a save in flight is never doubled.
 */
export function useKeeperNotesAutosave({ campaignId, scenarioId, sceneId, notesVersion, onDone, onLeave }: UseKeeperNotesAutosaveArgs) {
  const [state, dispatch] = useReducer(applyKeeperNotesSaveEvent, notesVersion, initialKeeperNotesSave)
  const save = useSaveKeeperNotes(campaignId, scenarioId, sceneId)
  const queryClient = useQueryClient()
  // The mutation result is a new object every render; callbacks and the unmount flush read it through a ref instead.
  const saveRef = useRef(save)
  const stateRef = useRef(state)
  const onDoneRef = useRef(onDone)
  const onLeaveRef = useRef(onLeave)
  const sendNowRef = useRef<(current: KeeperNotesSaveState) => boolean>(() => false)
  const saveNowRef = useRef<() => Promise<boolean>>(() => Promise.resolve(false))
  // The promise the current saveNow waits on; a second call while one is pending joins the same wait.
  const saveWaiterRef = useRef<{ promise: Promise<boolean>; resolve: (saved: boolean) => void } | null>(null)
  // Promise callbacks run outside render, so the chained save reads the latest handlers through these refs.
  const finishSaveRef = useRef<(saved: SavedKeeperNotes) => void>(() => undefined)
  const failSaveRef = useRef<(error: unknown) => void>(() => undefined)
  // The save in flight, if any, with the content it carries; the unmount flush and Done chain a change typed during
  // it on this promise. Refs, not the reducer state: promise callbacks run before React commits the dispatches they
  // just issued, so state read there would still name the superseded save.
  const inflightRef = useRef<{ promise: Promise<SavedKeeperNotes>; content: RichTextDocument | null } | null>(null)
  // The latest content the editor reported, by reference; a save carries it when it launched with the same reference.
  const latestEditRef = useRef<RichTextDocument | null>(null)
  // Set by the unmount cleanup and cleared on every commit; a save that settles after unmount must not re-send,
  // because the unmount flush already owns the resend.
  const unmountedRef = useRef(false)
  const [tooLong, setTooLong] = useState(false)
  const [showDoneOfflineHint, setShowDoneOfflineHint] = useState(false)
  useUnsavedChangesPrompt(hasUnsavedChanges(state))

  /** Resolves the save waiter, if any, and forgets it. */
  const settleWaiter = useCallback((saved: boolean) => {
    saveWaiterRef.current?.resolve(saved)
    saveWaiterRef.current = null
  }, [])

  const failSave = useCallback(
    (error: unknown) => {
      inflightRef.current = null
      settleWaiter(false)
      if (error instanceof KeeperNotesConflictError) {
        dispatch({ type: 'saveConflict', keeperNotes: error.current.keeperNotes, notesVersion: error.current.notesVersion })
      } else if (error instanceof SceneValidationError) {
        dispatch({ type: 'saveRefused' })
      } else if (error instanceof SceneNotFoundError) {
        dispatch({ type: 'sceneGone' })
      } else {
        dispatch({ type: 'saveFailed', offline: !onlineManager.isOnline() })
      }
    },
    [settleWaiter],
  )

  // React 18+ ignores state updates after unmount, so confirmations need no mounted check; this also keeps
  // them working under StrictMode remounting (dev and E2E mount, cleanup, remount without re-init).
  // A change typed during the save is re-saved at once with the confirmed version; Done and saveNow wait for it.
  const finishSave = useCallback(
    (saved: SavedKeeperNotes) => {
      const inflight = inflightRef.current
      inflightRef.current = null
      const resave = inflight !== null && latestEditRef.current !== inflight.content ? latestEditRef.current : undefined
      if (resave !== undefined) {
        dispatch({ type: 'saveSucceeded', notesVersion: saved.notesVersion })
        if (unmountedRef.current) {
          return
        }
        if (!fitsByteLimit(resave)) {
          setTooLong(true)
          settleWaiter(false)
          return
        }
        setTooLong(false)
        dispatch({ type: 'saveRequested' })
        const chained = saveRef.current.mutateAsync({ keeperNotes: resave, notesVersion: saved.notesVersion })
        inflightRef.current = { promise: chained, content: resave }
        void chained.then(finishSaveRef.current, failSaveRef.current)
        return
      }
      dispatch({ type: 'saveSucceeded', notesVersion: saved.notesVersion })
      settleWaiter(true)
    },
    [settleWaiter],
  )

  const launch = useCallback((content: RichTextDocument | null, version: number): boolean => {
    setTooLong(false)
    const pending = saveRef.current.mutateAsync({ keeperNotes: content, notesVersion: version })
    inflightRef.current = { promise: pending, content }
    void pending.then(finishSaveRef.current, failSaveRef.current)
    return true
  }, [])

  /** The editor's content fits the server's size limit; otherwise the over-limit flag goes up and nothing is sent. */
  const fitsLimit = useCallback((content: RichTextDocument | null): boolean => {
    if (content && richTextByteLength(content) > RICH_TEXT_MAX_BYTES) {
      setTooLong(true)
      return false
    }
    return true
  }, [])

  // Sends from a state with unsaved changes, without doubling a save in flight.
  const sendNow = useCallback(
    (current: KeeperNotesSaveState): boolean => {
      if (!isSendable(current) || !onlineManager.isOnline()) {
        if (!onlineManager.isOnline() && current.status !== 'offline') {
          dispatch({ type: 'wentOffline' })
        }
        return false
      }
      if (!fitsLimit(current.content)) {
        return false
      }
      dispatch({ type: 'saveRequested' })
      return launch(current.content, current.baseVersion)
    },
    [fitsLimit, launch],
  )

  // One debounced save per change.
  useEffect(() => {
    if (state.status !== 'pending') {
      return
    }
    const timer = setTimeout(() => void sendNowRef.current(state), DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [state])

  // A failed save retries after 2 seconds, then after 4 seconds.
  useEffect(() => {
    if (state.status !== 'retrying') {
      return
    }
    const delay = state.attempts <= RETRY_DELAYS_MS.length ? RETRY_DELAYS_MS[state.attempts - 1] : RETRY_DELAYS_MS.at(-1)!
    const timer = setTimeout(() => void sendNowRef.current(state), delay)
    return () => clearTimeout(timer)
  }, [state])

  // The browser going offline pauses saving; coming back resumes it and clears the Done hint.
  useEffect(
    () =>
      onlineManager.subscribe(() => {
        if (onlineManager.isOnline()) {
          setShowDoneOfflineHint(false)
          dispatch({ type: 'cameOnline' })
        } else {
          dispatch({ type: 'wentOffline' })
        }
      }),
    [],
  )

  /**
   * Sends a waiting, retrying, or failed change at once (or joins the save in flight) and resolves true once the
   * latest editor content is confirmed; at once when idle or saved. Resolves false at once on the first unconfirmed
   * outcome (retrying, failed, offline, conflict, refused, gone, too long). Never leaves editing and never sets the
   * Done hint. A second call while one is pending joins the same wait.
   */
  const saveNow = useCallback((): Promise<boolean> => {
    const current = stateRef.current
    if (isConfirmedStatus(current.status)) {
      return Promise.resolve(true)
    }
    if (isUnconfirmedStatus(current.status)) {
      return Promise.resolve(false)
    }
    // A saveNow is already waiting for the latest content to be confirmed; join it instead of sending again.
    // The waiter resolves true only once the latest content confirms, so joining never confirms stale text.
    if (saveWaiterRef.current !== null) {
      return saveWaiterRef.current.promise
    }
    const waiter = (saveWaiterRef.current = deferredSave())
    if (current.status !== 'saving') {
      if (!sendNowRef.current(current)) {
        settleWaiter(false)
        return Promise.resolve(false)
      }
      return waiter.promise
    }
    if (!onlineManager.isOnline()) {
      settleWaiter(false)
      return Promise.resolve(false)
    }
    if (!fitsByteLimit(current.content)) {
      setTooLong(true)
      settleWaiter(false)
      return Promise.resolve(false)
    }
    return waiter.promise
  }, [settleWaiter])

  /**
   * Finishes editing like Done: with nothing unsaved it returns true at once; with a waiting or in-flight save it
   * saves at once and resolves true once the save is confirmed. A failed, refused, conflicting, missing, or offline
   * save keeps the editor open and resolves false, so the caller leaves it alone.
   */
  const finishEditing = useCallback((): Promise<boolean> => {
    const current = stateRef.current
    if (current.status === 'idle' || current.status === 'saved') {
      onDoneRef.current()
      return Promise.resolve(true)
    }
    if (current.status === 'offline') {
      setShowDoneOfflineHint(true)
      return Promise.resolve(false)
    }
    if (current.status === 'conflict' || current.status === 'refused' || current.status === 'gone') {
      return Promise.resolve(false)
    }
    return saveNowRef.current().then((saved) => {
      if (saved) {
        onDoneRef.current()
      }
      return saved
    })
  }, [])

  // Leaving with an unsaved change still tries to save it once; the cache merge keeps it.
  // A refused save is never sent: its content failed validation and stays for the Keeper to fix.
  // A change typed while a save is in flight chains on that save, then sends the latest content once.
  useEffect(
    () => () => {
      unmountedRef.current = true
      settleWaiter(false)
      reportUnmountSave(stateRef.current, {
        send: (content, version) => saveRef.current.mutateAsync({ keeperNotes: content, notesVersion: version }),
        inflight: inflightRef.current,
        report: onLeaveRef.current,
      })
    },
    [settleWaiter],
  )

  // Done with unsaved changes saves at once and leaves only once the save is confirmed.
  const requestDone = useCallback(() => {
    void finishEditing()
  }, [finishEditing])

  /** Saves again after a failed save. */
  const retryNow = useCallback(() => {
    void sendNowRef.current(stateRef.current)
  }, [])

  /** Takes the newer notes from a conflict; the editor remounts with them and the cache follows. */
  const reloadServer = useCallback(() => {
    const current = stateRef.current
    if (current.status !== 'conflict') {
      return
    }
    queryClient.setQueryData<Scene>(sceneQueryKeys.detail(campaignId, scenarioId, sceneId), (cached) =>
      cached === undefined ? cached : { ...cached, keeperNotes: current.serverNotes, notesVersion: current.serverVersion },
    )
    dispatch({ type: 'reloadServer' })
  }, [campaignId, queryClient, scenarioId, sceneId])

  /** Saves the editor's content over the newer notes. */
  const keepMine = useCallback(() => {
    const current = stateRef.current
    if (current.status !== 'conflict' || !fitsLimit(current.content)) {
      return
    }
    dispatch({ type: 'keepMine' })
    launch(current.content, current.serverVersion)
  }, [fitsLimit, launch])

  /** Reports a content change; clears an over-limit flag so a shorter text saves again. */
  const edited = useCallback((content: RichTextDocument | null) => {
    setTooLong(false)
    latestEditRef.current = content
    dispatch({ type: 'edited', content })
  }, [])

  // Callbacks and timers read the latest values through refs; refs change in an effect, never during render.
  useEffect(() => {
    unmountedRef.current = false
    saveRef.current = save
    stateRef.current = state
    onDoneRef.current = onDone
    onLeaveRef.current = onLeave
    sendNowRef.current = sendNow
    saveNowRef.current = saveNow
    finishSaveRef.current = finishSave
    failSaveRef.current = failSave
  })

  return { state, edited, requestDone, finishEditing, saveNow, retryNow, reloadServer, keepMine, tooLong, showDoneOfflineHint }
}
