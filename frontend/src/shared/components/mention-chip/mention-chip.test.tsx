import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { MentionChip } from '@/shared/components/mention-chip/mention-chip'
import type { MentionNameEntry } from '@/shared/components/mention-chip/mention-names-context'
import { MentionNamesProvider } from '@/shared/components/mention-chip/mention-names-provider'
import type { MentionOpening } from '@/shared/components/mention-chip/mention-opening-context'
import { MentionOpeningProvider } from '@/shared/components/mention-chip/mention-opening-provider'
import type { OpenPanel } from '@/shared/components/side-panel/sidePanelParams'

vi.mock('@tanstack/react-router', async () => (await import('@/shared/test-support/routerMock')).routerMock)

const knott = { targetType: 'HumanNpc', targetId: 'n1', ownerType: null, ownerId: null, ownerScenarioId: null, name: 'Mr. Knott', revealedToPresentCount: null } as const

const { mockPanelOf, mockOpenPanel } = vi.hoisted(() => ({ mockPanelOf: vi.fn(), mockOpenPanel: vi.fn() }))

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
      { targetType: 'HumanNpc', targetId: 'n1', ownerType: null, ownerId: null, ownerScenarioId: null, name: null, revealedToPresentCount: null },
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

  it('keeps the wrapping decoration class (ux.md section 5)', () => {
    const { container } = renderChip({ targetType: 'HumanNpc', targetId: 'n1', lastKnownName: 'Mr. Knott' }, [{ ...knott }])

    expect(container.querySelector('[data-mention-chip]')).toHaveClass('[box-decoration-break:clone]')
  })
})

// A live chip in the reading state with a Mention opening (specs/mentions/ux.md section 6, MEN-UX-11, MEN-A11Y-8).
describe('mention chip opening', () => {
  const panel: OpenPanel = { type: 'item', itemId: 'k1' }

  function renderLiveChip(opening: MentionOpening, mentions: MentionNameEntry[] = [{ ...knott }]) {
    return render(
      <MentionNamesProvider mentions={mentions}>
        <MentionOpeningProvider opening={opening}>
          <MentionChip targetType="HumanNpc" targetId="n1" lastKnownName="Mr. Knott" />
        </MentionOpeningProvider>
      </MentionNamesProvider>,
    )
  }

  function activeSceneOpening(): MentionOpening {
    return { campaignId: 'c1', from: 'active-scene', panelOf: mockPanelOf, openPanel: mockOpenPanel }
  }

  beforeEach(() => {
    vi.clearAllMocks()
    mockPanelOf.mockReturnValue(panel)
  })

  it('is a link named by the shown name with the page href', () => {
    renderLiveChip(activeSceneOpening())

    const link = screen.getByRole('link', { name: 'Mr. Knott' })
    expect(link).toBeInTheDocument()
    expect(link.getAttribute('href')).toBe('/campaigns/c1/human-npcs/n1?from=active-scene')
    expect(link.querySelector('[data-mention-chip]')).toHaveClass('[box-decoration-break:clone]')
  })

  it('is never a link when removed, even with an opening', () => {
    const { container } = renderLiveChip(activeSceneOpening(), [
      { targetType: 'HumanNpc', targetId: 'n1', ownerType: null, ownerId: null, ownerScenarioId: null, name: null, revealedToPresentCount: null },
    ])

    expect(screen.getByText('Removed: Mr. Knott')).toBeInTheDocument()
    expect(container.querySelector('a')).not.toBeInTheDocument()
  })

  it('is not a link when the read has no entry yet', () => {
    const { container } = renderLiveChip(activeSceneOpening(), [])

    expect(screen.getByText('Mr. Knott')).toBeInTheDocument()
    expect(container.querySelector('a')).not.toBeInTheDocument()
  })

  it('opens the fitting panel on a plain click without navigating', () => {
    renderLiveChip(activeSceneOpening())

    const link = screen.getByRole('link', { name: 'Mr. Knott' })
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    link.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(true)
    expect(mockPanelOf).toHaveBeenCalledWith({ targetType: 'HumanNpc', targetId: 'n1', ownerType: null, ownerId: null })
    expect(mockOpenPanel).toHaveBeenCalledWith(panel, link)
  })

  it('leaves modified and middle clicks to the browser', () => {
    renderLiveChip(activeSceneOpening())

    const link = screen.getByRole('link', { name: 'Mr. Knott' })
    fireEvent.click(link, { ctrlKey: true })
    fireEvent.click(link, { metaKey: true })
    fireEvent(link, new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 }))

    expect(mockOpenPanel).not.toHaveBeenCalled()
  })

  it('navigates to the page on a plain click without a panel mapping', () => {
    renderLiveChip({ campaignId: 'c1' })

    const link = screen.getByRole('link', { name: 'Mr. Knott' })
    fireEvent.click(link)

    expect(mockOpenPanel).not.toHaveBeenCalled()
    expect(link.getAttribute('href')).toBe('/campaigns/c1/human-npcs/n1')
  })

  it('opens the fitting panel on Enter', async () => {
    const user = userEvent.setup()
    renderLiveChip(activeSceneOpening())

    const link = screen.getByRole('link', { name: 'Mr. Knott' })
    link.focus()
    await user.keyboard('{Enter}')

    expect(mockOpenPanel).toHaveBeenCalledWith(panel, link)
  })
})
