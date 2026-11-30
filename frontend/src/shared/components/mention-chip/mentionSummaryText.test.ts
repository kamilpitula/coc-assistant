import { describe, expect, it } from 'vitest'

import { summaryDescription } from '@/shared/components/mention-chip/mentionSummaryText'

describe('summaryDescription', () => {
  it('reads "{label}: {value}." for each fact', () => {
    expect(
      summaryDescription([
        { label: 'Player', value: 'Harvey Walters' },
        { label: 'HP', value: '12' },
      ]),
    ).toBe('Player: Harvey Walters. HP: 12.')
  })

  it('reads "not set" for a missing value', () => {
    expect(summaryDescription([{ label: 'Occupation', value: null }])).toBe('Occupation: not set.')
  })

  it('is empty with no facts', () => {
    expect(summaryDescription([])).toBe('')
  })
})
