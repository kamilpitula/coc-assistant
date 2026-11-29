import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { MentionChip } from '@/shared/components/mention-chip/mention-chip'
import type { MentionNameEntry } from '@/shared/components/mention-chip/mention-names-context'
import { MentionNamesProvider } from '@/shared/components/mention-chip/mention-names-provider'

const knott = { targetType: 'HumanNpc', targetId: 'n1', ownerType: null, ownerId: null, name: 'Mr. Knott' } as const

function renderChip(
  props: { targetType: 'HumanNpc'; targetId: string; lastKnownName: string },
  mentions: MentionNameEntry[] = [],
) {
  return render(
    <MentionNamesProvider mentions={mentions}>
      <MentionChip {...props} />
    </MentionNamesProvider>,
  )
}

describe('mention chip', () => {
  it('shows the resolved current name when the read has an entry', () => {
    renderChip({ targetType: 'HumanNpc', targetId: 'n1', lastKnownName: 'Old name' }, [{ ...knott }])

    expect(screen.getByText('Mr. Knott')).toBeInTheDocument()
    expect(screen.queryByText('Old name')).not.toBeInTheDocument()
  })

  it('shows the stored name as a live chip when the read has no entry yet', () => {
    const { container } = renderChip({ targetType: 'HumanNpc', targetId: 'n1', lastKnownName: 'Mr. Knott' })

    expect(screen.getByText('Mr. Knott')).toBeInTheDocument()
    expect(container.querySelector('[data-removed]')).not.toBeInTheDocument()
  })

  it('shows a removed chip when the target resolves to null', () => {
    const { container } = renderChip({ targetType: 'HumanNpc', targetId: 'n1', lastKnownName: 'Mr. Knott' }, [
      { targetType: 'HumanNpc', targetId: 'n1', ownerType: null, ownerId: null, name: null },
    ])

    expect(screen.getByText('Removed: Mr. Knott')).toBeInTheDocument()
    expect(container.querySelector('[data-removed="true"]')).toBeInTheDocument()
  })

  it('is never a link and never focusable', () => {
    const { container } = renderChip({ targetType: 'HumanNpc', targetId: 'n1', lastKnownName: 'Mr. Knott' }, [{ ...knott }])

    expect(container.querySelector('a, button, [tabindex]')).not.toBeInTheDocument()
  })

  it('hides its type icon from assistive technology', () => {
    const { container } = renderChip({ targetType: 'HumanNpc', targetId: 'n1', lastKnownName: 'Mr. Knott' }, [{ ...knott }])

    for (const icon of container.querySelectorAll('svg')) {
      expect(icon.getAttribute('aria-hidden')).toBe('true')
    }
  })
})
