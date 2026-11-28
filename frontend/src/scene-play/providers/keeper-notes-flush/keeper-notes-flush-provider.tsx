import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'

import { activeSceneQueryKeys } from '@/scene-play/services/activeSceneApi'

import {
  KeeperNotesFlushContext,
  type KeeperNotesFlushRegistration,
  type KeeperNotesFlushValue,
  type KeeperNotesSceneRef,
} from './keeper-notes-flush-context'

interface KeeperNotesFlushProviderProps {
  campaignId: string
  children: ReactNode
}

/**
 * Coordinates "Finish Scene" (header) with Run's notes editor (Outlet) without either knowing the other
 * (PBI-SPL-010 design record D2): the editor registers its flush, the header flushes it before finishing, and an
 * unconfirmed leave shows the unsaved-notes Alert once the Scene has stopped being Active.
 */
export function KeeperNotesFlushProvider({ campaignId, children }: KeeperNotesFlushProviderProps) {
  const queryClient = useQueryClient()
  const registrationRef = useRef<KeeperNotesFlushRegistration | null>(null)
  const [unsavedNotes, setUnsavedNotes] = useState<KeeperNotesSceneRef | null>(null)

  const register = useCallback((registration: KeeperNotesFlushRegistration) => {
    registrationRef.current = registration
    return () => {
      if (registrationRef.current === registration) {
        registrationRef.current = null
      }
    }
  }, [])

  const flushBeforeFinish = useCallback((): Promise<boolean> => {
    const registration = registrationRef.current
    if (registration === null) {
      return Promise.resolve(true)
    }
    return registration.saveNow()
  }, [])

  const reportLeave = useCallback(
    (scene: KeeperNotesSceneRef, saved: Promise<boolean>) => {
      void saved.then((confirmed) => {
        if (!confirmed && queryClient.getQueryData(activeSceneQueryKeys.detail(campaignId)) === null) {
          setUnsavedNotes(scene)
        }
      })
    },
    [campaignId, queryClient],
  )

  const markUnsaved = useCallback((scene: KeeperNotesSceneRef) => {
    setUnsavedNotes(scene)
  }, [])

  const clear = useCallback(() => {
    setUnsavedNotes(null)
  }, [])

  const value = useMemo<KeeperNotesFlushValue>(
    () => ({ register, flushBeforeFinish, reportLeave, unsavedNotes, markUnsaved, clear }),
    [register, flushBeforeFinish, reportLeave, unsavedNotes, markUnsaved, clear],
  )

  return <KeeperNotesFlushContext.Provider value={value}>{children}</KeeperNotesFlushContext.Provider>
}
