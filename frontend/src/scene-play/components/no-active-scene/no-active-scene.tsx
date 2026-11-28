import { Link } from '@tanstack/react-router'
import type { Ref } from 'react'

import type { KeeperNotesSceneRef } from '@/scene-play/providers/keeper-notes-flush/keeper-notes-flush-context'
import { Alert } from '@/shared/components/ui/alert'
import { buttonVariants } from '@/shared/components/ui/button'

interface NoActiveSceneProps {
  campaignId: string
  isKeeper: boolean
  headingRef?: Ref<HTMLHeadingElement>
  /**
   * The Finished Scene whose Keeper notes were not saved before the finish (specs/scene-play/ux.md section 25.2):
   * the Alert directly after the heading links to its Scene page, where the notes can still be edited.
   */
  unsavedNotes?: KeeperNotesSceneRef | null
}

/** What both roles see while no Scene is Active (specs/scene-play/ux.md section 4.3). */
export function NoActiveScene({ campaignId, isKeeper, headingRef, unsavedNotes }: NoActiveSceneProps) {
  return (
    <section className="flex max-w-2xl flex-col items-start gap-3">
      <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold outline-none">
        No Active Scene
      </h1>
      {unsavedNotes !== null && unsavedNotes !== undefined && (
        <Alert variant="warning" role="alert">
          <p>Your latest Keeper notes weren&apos;t saved.</p>
          <Link
            to="/campaigns/$campaignId/scenarios/$scenarioId/scenes/$sceneId"
            params={{ campaignId, scenarioId: unsavedNotes.scenarioId, sceneId: unsavedNotes.sceneId }}
            className="underline"
          >
            Open {unsavedNotes.title} in Scenario
          </Link>
        </Alert>
      )}
      <p className="text-sm">No Scene is being played right now.</p>
      {isKeeper && <p className="text-sm text-muted-foreground">Start a Scene from its page in a Scenario.</p>}
      <Link to="/campaigns/$campaignId" params={{ campaignId }} className={buttonVariants({ variant: 'link', className: 'px-0' })}>
        Back to your Campaign
      </Link>
    </section>
  )
}
