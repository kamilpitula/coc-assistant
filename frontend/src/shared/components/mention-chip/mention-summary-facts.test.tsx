import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { MentionSummaryFacts } from '@/shared/components/mention-chip/mention-summary-facts'

describe('mention summary facts', () => {
  it('shows the header with the type icon hidden from assistive technology', () => {
    const { container } = render(
      <MentionSummaryFacts targetType="Item" title="Walter Corbitt's diary" status="ready" facts={[{ label: 'Held by', value: 'Harvey Walters' }]} />,
    )

    expect(screen.getByText("Walter Corbitt's diary")).toBeInTheDocument()
    for (const icon of container.querySelectorAll('svg')) {
      expect(icon.getAttribute('aria-hidden')).toBe('true')
    }
  })

  it('shows dt/dd pairs with an em dash and hidden text for a missing value', () => {
    const { container } = render(
      <MentionSummaryFacts
        targetType="Investigator"
        title="Harvey Walters"
        status="ready"
        facts={[
          { label: 'Player', value: 'Harvey Walters' },
          { label: 'Occupation', value: null },
        ]}
      />,
    )

    const terms = container.querySelectorAll('dt')
    expect([...terms].map((term) => term.textContent)).toEqual(['Player', 'Occupation'])
    expect(screen.getByText('Harvey Walters', { selector: 'dd' })).toBeInTheDocument()
    expect(screen.getByText('\u2014')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText('not set')).toHaveClass('sr-only')
  })

  it('clamps the description to three lines', () => {
    const { container } = render(
      <MentionSummaryFacts
        targetType="Item"
        title="Walter Corbitt's diary"
        status="ready"
        facts={[{ label: 'Description', value: 'A leather diary, worn with age.', clamp: true }]}
      />,
    )

    expect(container.querySelector('dd')).toHaveClass('line-clamp-3')
  })

  it('shows three skeleton lines while loading and no list', () => {
    const { container } = render(<MentionSummaryFacts targetType="Item" title="Walter Corbitt's diary" status="loading" facts={[]} />)

    expect(container.querySelectorAll('.animate-pulse')).toHaveLength(3)
    expect(container.querySelector('dl')).not.toBeInTheDocument()
  })

  it('shows the failure copy after a failure', () => {
    render(<MentionSummaryFacts targetType="Item" title="Walter Corbitt's diary" status="error" facts={[]} />)

    expect(screen.getByText("Couldn't load this summary.")).toBeInTheDocument()
  })
})
