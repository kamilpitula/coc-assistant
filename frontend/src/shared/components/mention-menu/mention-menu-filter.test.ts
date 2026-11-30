import { describe, expect, it } from 'vitest'

import type { MentionCandidate } from '@/shared/components/mention-menu/mention-candidate'
import { visibleMentionCandidates } from '@/shared/components/mention-menu/mention-menu-filter'

function row(name: string, group: 'scene' | 'campaign'): MentionCandidate {
  return { key: `${group}:${name}`, targetType: 'Item', targetId: name, name, detail: 'Item', ownerType: null, ownerId: null, group, subheading: 'Items' }
}

// The menu order: this Scene first, then the rest of the Campaign (specs/mentions/ux.md section 4.2, Structure).
const all = [
  row('Harvey Walters', 'scene'),
  row('Mr. Knott', 'scene'),
  row('Lucy Ward', 'campaign'),
  row("Walter's ring", 'campaign'),
]

describe('visibleMentionCandidates', () => {
  it('shows only this Scene on a bare "@"', () => {
    expect(visibleMentionCandidates(all, '')).toEqual([all[0], all[1]])
  })

  it('shows both groups from the first typed character, filtered case-insensitively anywhere in the name', () => {
    expect(visibleMentionCandidates(all, 'W').map((candidate) => [candidate.group, candidate.name])).toEqual([
      ['scene', 'Harvey Walters'],
      ['campaign', 'Lucy Ward'],
      ['campaign', "Walter's ring"],
    ])
  })

  it('keeps menu order, so this Scene stays first', () => {
    expect(visibleMentionCandidates(all, 'r').map((candidate) => candidate.name)).toEqual([
      'Harvey Walters',
      'Mr. Knott',
      'Lucy Ward',
      "Walter's ring",
    ])
  })
})
