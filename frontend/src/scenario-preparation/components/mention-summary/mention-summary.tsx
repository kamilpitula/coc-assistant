import type { ReactNode } from 'react'

import { useKeeperInvestigator } from '@/campaign-play/hooks/useKeeperInvestigators'
import { investigatorSummaryFacts } from '@/campaign-play/services/investigatorSummaryFacts'
import { useMentionTargets } from '@/scenario-preparation/hooks/useMentionTargets'
import { useHumanNpc, useMythosCreature } from '@/scenario-preparation/hooks/useNonPlayerEntities'
import { useItem } from '@/scenario-preparation/hooks/useItems'
import { handoutSummaryFacts, humanNpcSummaryFacts, itemSummaryFacts, mythosCreatureSummaryFacts } from '@/scenario-preparation/services/mentionSummaryFacts'
import type { HandoutSummary } from '@/scenario-preparation/types/Handout'
import type { ItemLink } from '@/scenario-preparation/types/Item'
import type { NonPlayerEntityLink, SceneStatus } from '@/scenario-preparation/types/Scene'
import { useMentionEntry } from '@/shared/components/mention-chip/mention-names-context'
import { MentionSummaryFacts, type MentionSummaryStatus } from '@/shared/components/mention-chip/mention-summary-facts'
import type { MentionTargetType } from '@/shared/components/mention-menu/mention-candidate'
import type { MentionTarget } from '@/shared/components/mention-chip/mentionPage'

/** What a Mention summary body reads: the host Scene's identity and the material the card facts come from. */
export interface MentionSummaryMaterial {
  campaignId: string
  sceneId: string
  status: SceneStatus
  investigatorsPresent: string[]
  nonPlayerEntityLinks: NonPlayerEntityLink[]
  itemLinks: ItemLink[]
  handouts: HandoutSummary[]
}

interface SummaryBodyProps {
  targetId: string
  material: MentionSummaryMaterial
}

/** Loading while a read settles, failed on a query error or a target missing after the notes resolved. */
function statusOf(query: { isPending: boolean; isError: boolean }, data: unknown): MentionSummaryStatus {
  if (query.isPending) {
    return 'loading'
  }
  return query.isError || data === null || data === undefined ? 'error' : 'ready'
}

function InvestigatorBody({ targetId, material }: SummaryBodyProps) {
  const query = useKeeperInvestigator(material.campaignId, targetId)
  const name = useMentionEntry('Investigator', targetId)?.name ?? ''
  const status = statusOf(query, query.data)
  // No presence row while the Scene is Prepared (specs/mentions/ux.md section 7.4).
  const present = material.status === 'Prepared' ? null : material.investigatorsPresent.includes(targetId)
  const facts = status === 'ready' && query.data ? investigatorSummaryFacts(query.data.characterSheet, query.data.playerName, present) : []

  return <MentionSummaryFacts targetType="Investigator" title={name} facts={facts} status={status} />
}

function HumanNpcBody({ targetId, material }: SummaryBodyProps) {
  const query = useHumanNpc(material.campaignId, targetId, true)
  const name = useMentionEntry('HumanNpc', targetId)?.name ?? ''
  const status = statusOf(query, query.data)
  const playerFacingName = material.nonPlayerEntityLinks.find((link) => link.nonPlayerEntity.id === targetId)?.playerFacingName ?? null
  const facts = status === 'ready' && query.data ? humanNpcSummaryFacts(query.data, playerFacingName) : []

  return <MentionSummaryFacts targetType="HumanNpc" title={name} facts={facts} status={status} />
}

function MythosCreatureBody({ targetId, material }: SummaryBodyProps) {
  const query = useMythosCreature(material.campaignId, targetId, true)
  const name = useMentionEntry('MythosCreature', targetId)?.name ?? ''
  const status = statusOf(query, query.data)
  const playerFacingName = material.nonPlayerEntityLinks.find((link) => link.nonPlayerEntity.id === targetId)?.playerFacingName ?? null
  const facts = status === 'ready' && query.data ? mythosCreatureSummaryFacts(query.data, playerFacingName) : []

  return <MentionSummaryFacts targetType="MythosCreature" title={name} facts={facts} status={status} />
}

/** The holder's name from the shared Mention targets, or null while no one holds the Item. */
function holderNameOf(investigators: readonly { id: string; name: string }[] | undefined, holderId: string | null): string | null {
  if (holderId === null) {
    return null
  }
  return investigators?.find((investigator) => investigator.id === holderId)?.name ?? null
}

function ItemBody({ targetId, material }: SummaryBodyProps) {
  const query = useItem(material.campaignId, targetId, true)
  const targets = useMentionTargets(material.campaignId, true)
  const name = useMentionEntry('Item', targetId)?.name ?? ''
  const status = statusOf(query, query.data)
  const holderName = status === 'ready' ? holderNameOf(targets.data?.investigators, query.data?.holder?.investigatorId ?? null) : null
  const facts = status === 'ready' && query.data ? itemSummaryFacts(query.data, holderName) : []

  return <MentionSummaryFacts targetType="Item" title={name} facts={facts} status={status} />
}

/** "This Scene" for a Handout of the Scene whose notes hold the Mention, else the owning Scene's or Item's title. */
function handoutOwnerLabel(handout: { owner: { type: string; id: string; title: string } } | undefined, sceneId: string): string {
  if (handout && handout.owner.type === 'Scene' && handout.owner.id === sceneId) {
    return 'This Scene'
  }
  return handout?.owner.title ?? ''
}

function handoutStatus(query: { isPending: boolean; isError: boolean }, handout: unknown, name: string | null | undefined): MentionSummaryStatus {
  if (query.isPending) {
    return 'loading'
  }
  return query.isError || !handout || !name ? 'error' : 'ready'
}

/**
 * A Handout makes no read of its own: the kind, visibility, and owner come from the shared Mention targets, and the
 * Reveal count from the Scene read's entry (PBI-MEN-004 design record D1).
 */
function HandoutBody({ targetId, material }: SummaryBodyProps) {
  const targets = useMentionTargets(material.campaignId, true)
  const entry = useMentionEntry('Handout', targetId)
  const handout = targets.data?.handouts.find((candidate) => candidate.id === targetId)
  const status = handoutStatus(targets, handout, entry?.name)
  const ownerLabel = handoutOwnerLabel(handout, material.sceneId)
  const revealed = entry?.revealedToPresentCount == null ? null : { count: entry.revealedToPresentCount, present: material.investigatorsPresent.length }
  const facts = status === 'ready' && handout ? handoutSummaryFacts({ kind: handout.kind, visibility: handout.visibility }, ownerLabel, revealed) : []

  return <MentionSummaryFacts targetType="Handout" title={entry?.name ?? ''} facts={facts} status={status} />
}

/** The body per target type: a lookup table, so no branch grows past the complexity limit (PBI-MEN-004 record, Patterns). */
const SUMMARY_BODIES: Record<MentionTargetType, (props: SummaryBodyProps) => ReactNode> = {
  Investigator: InvestigatorBody,
  HumanNpc: HumanNpcBody,
  MythosCreature: MythosCreatureBody,
  Item: ItemBody,
  Handout: HandoutBody,
}

/**
 * A Mention target's Keeper-only summary for the hover card and the touch Popover (specs/mentions/ux.md section 7).
 * Rendered only while the card is open, so the per-type reads run only then.
 */
export function MentionSummary({ target, material }: { target: MentionTarget; material: MentionSummaryMaterial }) {
  const Body = SUMMARY_BODIES[target.targetType]
  return <Body targetId={target.targetId} material={material} />
}
