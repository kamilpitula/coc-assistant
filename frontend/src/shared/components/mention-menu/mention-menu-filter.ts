import type { MentionCandidate } from '@/shared/components/mention-menu/mention-candidate'

/**
 * The rows the menu shows for the typed query: this Scene's on a bare "@", both groups from the first typed character,
 * filtered case-insensitively anywhere in the name (specs/mentions/ux.md section 4.2, Filter and Search gate).
 */
export function visibleMentionCandidates(candidates: MentionCandidate[], query: string): MentionCandidate[] {
  const lowered = query.toLowerCase()
  const matching = candidates.filter((candidate) => candidate.name.toLowerCase().includes(lowered))
  return query === '' ? matching.filter((candidate) => candidate.group === 'scene') : matching
}
