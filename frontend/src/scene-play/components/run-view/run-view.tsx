import { useEffect, useMemo, useRef } from 'react'

import { useCampaign } from '@/campaign-play/hooks/useCampaign'
import { RollRequestForm } from '@/roll-requests/components/roll-request-form/roll-request-form'
import { WaitingRolls } from '@/roll-requests/components/waiting-rolls/waiting-rolls'
import { KeeperNotesSection, type KeeperNotesSectionHandle, type MentionPanels, type SceneMentionMaterial } from '@/scenario-preparation/components/keeper-notes-section/keeper-notes-section'
import { useScene } from '@/scenario-preparation/hooks/useScenes'
import type { ClosingRollCounts } from '@/roll-requests/services/waitingRollCount'
import { ActiveSceneWall } from '@/scene-play/components/active-scene-wall/active-scene-wall'
import { InvestigatorsPresentSection } from '@/scene-play/components/investigators-present-section/investigators-present-section'
import { MaterialLoadState } from '@/scene-play/components/material-load-state/material-load-state'
import { useKeeperNotesFlush } from '@/scene-play/providers/keeper-notes-flush/keeper-notes-flush-context'
import { mentionPanelOf } from '@/scene-play/services/mentionPanel'
import type { KeeperActiveScene } from '@/scene-play/types/ActiveScene'
import { useSidePanel } from '@/shared/hooks/useSidePanel'
import { Card } from '@/shared/components/ui/card'
import { HeadingOffsetProvider } from '@/shared/providers/heading-offset/heading-offset'
import type { RichTextDocument } from '@/shared/types/RichText'

interface RunViewProps {
  campaignId: string
  scene: KeeperActiveScene
  /** Called after the Investigators present are saved with the closing rolls it closed. */
  onPresentSaved: (closing: ClosingRollCounts) => void
  /** Called after a Wall Entry is added from Run, so the page can say "Wall Entry added.". */
  onWallEntryAdded: () => void
  /** A roll was requested, so the page says "{target} roll requested from {names}.". */
  onRollRequested: (message: string) => void
  /** Called when a present change found the Scene finished, so the page can refetch. */
  onFinishedMeanwhile: () => void
}

/**
 * Run (specs/scene-play/ux.md sections 21.3 and 21.8, amended by specs/roll-requests/ux.md section 2): Keeper notes,
 * Request a roll, Waiting rolls, Investigators present, and the Wall as bordered cards, in that DOM order. Each column
 * stacks its own cards, so a tall Wall never pushes "Request a roll" away from the notes. From 1024px the right
 * column renders visually first (Wall above Investigators present) while the DOM order stays unchanged. Handouts,
 * Non-Player Entities, and Items never show here.
 */
export function RunView({ campaignId, scene, onPresentSaved, onWallEntryAdded, onFinishedMeanwhile, onRollRequested }: RunViewProps) {
  const campaign = useCampaign(campaignId)

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
        <div className="min-w-0">
          <RunCard>
            <KeeperNotesRegion campaignId={campaignId} scene={scene} />
          </RunCard>
        </div>
        <div className="min-w-0">
          <RunCard>
            <RollRequestForm
              campaignId={campaignId}
              investigators={scene.investigatorsPresent}
              onRequested={onRollRequested}
              // A 409 refetches the Active Scene, which lands on the no-Active-Scene state when the Scene is gone.
              onNoActiveScene={onFinishedMeanwhile}
            />
          </RunCard>
        </div>
        <div className="min-w-0">
          <RunCard>
            <WaitingRolls campaignId={campaignId} />
          </RunCard>
        </div>
      </div>
      <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
        <div className="min-w-0">
          <RunCard>
            <InvestigatorsPresentSection campaignId={campaignId} scene={scene} onSaved={onPresentSaved} onFinishedMeanwhile={onFinishedMeanwhile} />
          </RunCard>
        </div>
        {campaign.data && (
          <div className="min-w-0 lg:order-first">
            <ActiveSceneWall campaignId={campaignId} viewerRole={campaign.data.role} onWallEntryAdded={onWallEntryAdded} />
          </div>
        )}
      </div>
    </div>
  )
}

function RunCard({ children }: { children: React.ReactNode }) {
  return <Card className="min-w-0 p-4">{children}</Card>
}

/** Keeper notes with section 12's loading and failure states; the rest of Run is unaffected by either. */
function KeeperNotesRegion({ campaignId, scene }: { campaignId: string; scene: KeeperActiveScene }) {
  const material = useScene(campaignId, scene.scenarioId, scene.sceneId, true)

  if (material.isError || !material.data) {
    return <MaterialLoadState isError={material.isError} onRetry={() => void material.refetch()} />
  }

  return (
    <KeeperNotesEditor
      campaignId={campaignId}
      scene={scene}
      keeperNotes={material.data.keeperNotes}
      notesVersion={material.data.notesVersion}
      mentionMaterial={{
        status: material.data.status,
        investigatorsPresent: material.data.investigatorsPresent,
        nonPlayerEntityLinks: material.data.nonPlayerEntityLinks,
        itemLinks: material.data.itemLinks,
        handouts: material.data.handouts,
        keeperNotesMentions: material.data.keeperNotesMentions,
      }}
    />
  )
}

/**
 * Run's Keeper notes (specs/scene-play/ux.md section 25.1): the shared section in its collapsible mode, registered
 * with the flush provider so Finish saves a waiting change first. The offset keeps the notes' own headings one level
 * below the region's h2, as the read-only region did.
 */
function KeeperNotesEditor({
  campaignId,
  scene,
  keeperNotes,
  notesVersion,
  mentionMaterial,
}: {
  campaignId: string
  scene: KeeperActiveScene
  keeperNotes: RichTextDocument | null
  notesVersion: number
  mentionMaterial: SceneMentionMaterial
}) {
  const flush = useKeeperNotesFlush()
  const sectionRef = useRef<KeeperNotesSectionHandle | null>(null)
  const { open } = useSidePanel()
  // A Mention of this Scene's linked material opens its side panel; anywhere else (or without a fitting panel) the
  // chip links to the target's page (specs/mentions/spec.md, Click).
  const mentionPanels: MentionPanels = useMemo(
    () => ({ panelOf: (target) => mentionPanelOf(target, mentionMaterial), openPanel: open }),
    [mentionMaterial, open],
  )

  useEffect(
    () =>
      flush.register({
        title: scene.title,
        scenarioId: scene.scenarioId,
        sceneId: scene.sceneId,
        saveNow: () => sectionRef.current?.saveNow() ?? Promise.resolve(true),
      }),
    [flush, scene.title, scene.scenarioId, scene.sceneId],
  )

  return (
    <HeadingOffsetProvider value={1}>
      <KeeperNotesSection
        campaignId={campaignId}
        scenarioId={scene.scenarioId}
        sceneId={scene.sceneId}
        keeperNotes={keeperNotes}
        notesVersion={notesVersion}
        mentionMaterial={mentionMaterial}
        mentionPanels={mentionPanels}
        collapsible
        sectionRef={sectionRef}
        onLeave={(saved) =>
          flush.reportLeave({ title: scene.title, scenarioId: scene.scenarioId, sceneId: scene.sceneId }, saved)
        }
      />
    </HeadingOffsetProvider>
  )
}
