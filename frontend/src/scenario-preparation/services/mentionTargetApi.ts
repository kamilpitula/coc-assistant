import { z } from 'zod'

import { apiFetch } from '@/shared/services/apiFetch'
import { authHeaders } from '@/campaign-play/services/authHeaders'
import { handoutSummarySchema } from '@/scenario-preparation/services/sceneApi'

// The Campaign's Mention targets for the typeahead (specs/mentions/spec.md, Suggestions): Approved Investigators,
// Non-Player Entities, Items with their holder, and Handouts with their owning Scene or Item. Strict, so a field the
// contract does not name is rejected instead of silently passed on.
const mentionInvestigatorSchema = z.strictObject({ id: z.string(), name: z.string() })

const mentionNonPlayerEntitySchema = z.strictObject({
  id: z.string(),
  type: z.enum(['HumanNpc', 'MythosCreature']),
  name: z.string(),
})

const mentionItemSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  holder: z.strictObject({ investigatorId: z.string() }).nullable(),
})

const mentionHandoutOwnerSchema = z.strictObject({
  type: z.enum(['Scene', 'Item']),
  id: z.string(),
  title: z.string(),
  scenarioTitle: z.string().nullable(),
})

const mentionHandoutSchema = handoutSummarySchema.extend({ owner: mentionHandoutOwnerSchema })

const mentionTargetsSchema = z.strictObject({
  investigators: z.array(mentionInvestigatorSchema),
  nonPlayerEntities: z.array(mentionNonPlayerEntitySchema),
  items: z.array(mentionItemSchema),
  handouts: z.array(mentionHandoutSchema),
})

/** The Campaign's Mention targets as the endpoint sends them, each list ordered by name or title, then id. */
export type MentionTargetsData = z.infer<typeof mentionTargetsSchema>

export const mentionTargetQueryKeys = {
  all: (campaignId: string) => ['campaigns', campaignId, 'mention-targets'] as const,
  list: (campaignId: string) => ['campaigns', campaignId, 'mention-targets', 'list'] as const,
}

const mentionTargetsUrl = (campaignId: string): string => `/api/campaigns/${campaignId}/mention-targets`

/** Calls GET .../mention-targets; null when the API answers 404. */
export async function getMentionTargets(accessToken: string, campaignId: string): Promise<MentionTargetsData | null> {
  const response = await apiFetch(mentionTargetsUrl(campaignId), { headers: authHeaders(accessToken) })

  if (response.status === 404) {
    return null
  }
  if (!response.ok) {
    throw new Error(`Failed to load the Mention targets (${response.status})`)
  }

  return mentionTargetsSchema.parse(await response.json())
}
