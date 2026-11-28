import { createContext, useContext } from 'react'

/** The Run notes editor the finish waits for: where its unsaved-notes Alert links to, and how to flush it. */
export interface KeeperNotesFlushRegistration {
  title: string
  scenarioId: string
  sceneId: string
  /** Sends a waiting change at once and resolves true once the latest content is confirmed. */
  saveNow: () => Promise<boolean>
}

/** Where an unsaved-notes Alert links to: the Finished Scene's page in its Scenario. */
export interface KeeperNotesSceneRef {
  title: string
  scenarioId: string
  sceneId: string
}

export interface KeeperNotesFlushValue {
  /** Registers Run's notes editor; the returned function unregisters it. Only one editor registers at a time. */
  register: (registration: KeeperNotesFlushRegistration) => () => void
  /** True when nothing is registered or the registered editor confirms its latest content. */
  flushBeforeFinish: () => Promise<boolean>
  /** Shows the unsaved-notes Alert when the leave's save is unconfirmed and the Active Scene is gone. */
  reportLeave: (scene: KeeperNotesSceneRef, saved: Promise<boolean>) => void
  /** The Scene the unsaved-notes Alert links to, or null when no Alert shows. */
  unsavedNotes: KeeperNotesSceneRef | null
  /** Shows the unsaved-notes Alert for a finish that did not confirm the notes. */
  markUnsaved: (scene: KeeperNotesSceneRef) => void
  /** Hides the unsaved-notes Alert. */
  clear: () => void
}

/** Coordinates Finish (header) with Run's notes editor (Outlet) across their subtrees (PBI-SPL-010 design record D2). */
export const KeeperNotesFlushContext = createContext<KeeperNotesFlushValue | null>(null)

/** The flush coordination for the Active Scene layout; every Keeper sub-route renders inside the provider. */
export function useKeeperNotesFlush(): KeeperNotesFlushValue {
  const value = useContext(KeeperNotesFlushContext)
  if (value === null) {
    throw new Error('useKeeperNotesFlush must be used inside a KeeperNotesFlushProvider')
  }
  return value
}
