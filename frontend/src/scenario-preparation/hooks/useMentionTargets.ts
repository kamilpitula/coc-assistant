import { useQuery } from '@tanstack/react-query'

import { getMentionTargets, mentionTargetQueryKeys } from '@/scenario-preparation/services/mentionTargetApi'
import { useAccessToken } from '@/shared/hooks/useAccessToken'

/**
 * The Campaign's Mention targets for the typeahead (specs/mentions/spec.md, Suggestions). Only the Keeper's screens
 * enable it; the list refetches when the editor next opens, so there are no live updates.
 */
export function useMentionTargets(campaignId: string, enabled: boolean) {
  const getAccessToken = useAccessToken()

  return useQuery({
    queryKey: mentionTargetQueryKeys.list(campaignId),
    queryFn: async () => getMentionTargets(await getAccessToken(), campaignId),
    enabled,
  })
}
