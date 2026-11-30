import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { act, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MentionChip } from '@/shared/components/mention-chip/mention-chip'
import type { MentionNameEntry } from '@/shared/components/mention-chip/mention-names-context'
import { MentionNamesProvider } from '@/shared/components/mention-chip/mention-names-provider'
import type { MentionOpening } from '@/shared/components/mention-chip/mention-opening-context'
import { MentionOpeningProvider } from '@/shared/components/mention-chip/mention-opening-provider'
import { MentionSummaryProvider } from '@/shared/components/mention-chip/mention-summary-provider'
import type { OpenPanel } from '@/shared/components/side-panel/sidePanelParams'

vi.mock('@tanstack/react-router', async () => (await import('@/shared/test-support/routerMock')).routerMock)

const knott: MentionNameEntry = { targetType: 'HumanNpc', targetId: 'n1', ownerType: null, ownerId: null, ownerScenarioId: null, name: 'Mr. Knott', revealedToPresentCount: null }

const { mockPanelOf, mockOpenPanel } = vi.hoisted(() => ({ mockPanelOf: vi.fn(), mockOpenPanel: vi.fn() }))

function activeSceneOpening(): MentionOpening {
  return { campaignId: 'c1', from: 'active-scene', panelOf: mockPanelOf, openPanel: mockOpenPanel }
}

function stubSummary() {
  return { render: vi.fn((): ReactNode => <div data-testid="mention-summary">stub summary</div>) }
}

interface RenderLiveChipOptions {
  summary?: { render: () => ReactNode } | null
  opening?: MentionOpening
  mentions?: MentionNameEntry[]
}

function renderLiveChip(options?: RenderLiveChipOptions) {
  const { summary = stubSummary(), opening = activeSceneOpening(), mentions = [{ ...knott }] } = options ?? {}
  const tree = (
    <MentionNamesProvider mentions={mentions}>
      <MentionOpeningProvider opening={opening}>
        <MentionChip targetType="HumanNpc" targetId="n1" lastKnownName="Mr. Knott" />
      </MentionOpeningProvider>
    </MentionNamesProvider>
  )
  return summary === null ? render(tree) : render(<MentionSummaryProvider summary={summary}>{tree}</MentionSummaryProvider>)
}

function chipLink(): HTMLElement {
  return screen.getByRole('link', { name: 'Mr. Knott' })
}

function focusAsKeyboard(link: HTMLElement) {
  vi.spyOn(link, 'matches').mockImplementation((selector) => selector === ':focus-visible')
  fireEvent.focus(link)
}

describe('live mention chip summary', () => {
  const panel: OpenPanel = { type: 'item', itemId: 'k1' }

  beforeEach(() => {
    vi.clearAllMocks()
    mockPanelOf.mockReturnValue(panel)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('opens the card after hovering for 300ms', () => {
    vi.useFakeTimers()
    renderLiveChip()

    fireEvent.pointerEnter(chipLink(), { pointerType: 'mouse' })
    act(() => {
      vi.advanceTimersByTime(300)
    })

    expect(screen.getByTestId('mention-summary')).toBeInTheDocument()
  })

  it('opens the card at once on keyboard focus', () => {
    renderLiveChip()
    const link = chipLink()

    focusAsKeyboard(link)

    expect(screen.getByTestId('mention-summary')).toBeInTheDocument()
  })

  it('does not open the card at once on focus from a mouse click', () => {
    renderLiveChip()
    const link = chipLink()
    vi.spyOn(link, 'matches').mockReturnValue(false)

    fireEvent.focus(link)

    expect(screen.queryByTestId('mention-summary')).not.toBeInTheDocument()
  })

  it('closes the card on Escape without opening a panel', () => {
    renderLiveChip()
    focusAsKeyboard(chipLink())
    expect(screen.getByTestId('mention-summary')).toBeInTheDocument()

    fireEvent.keyDown(screen.getByTestId('mention-summary'), { key: 'Escape' })

    expect(screen.queryByTestId('mention-summary')).not.toBeInTheDocument()
    expect(mockOpenPanel).not.toHaveBeenCalled()
  })

  it('closes the card on blur', () => {
    renderLiveChip()
    const link = chipLink()
    focusAsKeyboard(link)
    expect(screen.getByTestId('mention-summary')).toBeInTheDocument()

    fireEvent.blur(link)

    expect(screen.queryByTestId('mention-summary')).not.toBeInTheDocument()
  })

  it('still opens the panel on a plain click and on Enter', () => {
    renderLiveChip()

    const link = chipLink()
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    act(() => {
      link.dispatchEvent(event)
    })

    expect(event.defaultPrevented).toBe(true)
    expect(mockOpenPanel).toHaveBeenCalledWith(panel, link)
  })

  it('leaves a modifier click to the browser', () => {
    renderLiveChip()

    fireEvent.click(chipLink(), { ctrlKey: true })

    expect(mockOpenPanel).not.toHaveBeenCalled()
  })

  it('shows no card without a summary', () => {
    vi.useFakeTimers()
    renderLiveChip({ summary: null })

    fireEvent.pointerEnter(chipLink(), { pointerType: 'mouse' })
    act(() => {
      vi.advanceTimersByTime(300)
    })

    expect(screen.queryByTestId('mention-summary')).not.toBeInTheDocument()
  })

  it('never calls render for a Removed chip', () => {
    const summary = stubSummary()
    const removed: MentionNameEntry = { ...knott, name: null }
    renderLiveChip({ summary, mentions: [removed] })

    expect(screen.getByText('Removed: Mr. Knott')).toBeInTheDocument()
    expect(summary.render).not.toHaveBeenCalled()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('never calls render for an unresolved chip or a chip without a page', () => {
    const summary = stubSummary()
    renderLiveChip({ summary, mentions: [] })
    expect(summary.render).not.toHaveBeenCalled()

    const pageLess: MentionNameEntry = { targetType: 'Handout', targetId: 'h1', ownerType: 'Scene', ownerId: 'a1', ownerScenarioId: null, name: 'The front door', revealedToPresentCount: null }
    render(
      <MentionNamesProvider mentions={[pageLess]}>
        <MentionOpeningProvider opening={activeSceneOpening()}>
          <MentionSummaryProvider summary={summary}>
            <MentionChip targetType="Handout" targetId="h1" lastKnownName="The front door" ownerType="Scene" ownerId="a1" />
          </MentionSummaryProvider>
        </MentionOpeningProvider>
      </MentionNamesProvider>,
    )
    expect(summary.render).not.toHaveBeenCalled()
  })

  it('never calls render in the editor', () => {
    const summary = stubSummary()
    render(
      <MentionNamesProvider mentions={[{ ...knott }]}>
        <MentionSummaryProvider summary={summary}>
          <MentionChip targetType="HumanNpc" targetId="n1" lastKnownName="Mr. Knott" />
        </MentionSummaryProvider>
      </MentionNamesProvider>,
    )

    expect(summary.render).not.toHaveBeenCalled()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('holds nothing focusable inside the hover card', () => {
    renderLiveChip()
    focusAsKeyboard(chipLink())

    const card = screen.getByTestId('mention-summary')
    expect(card.querySelector('a, button, input, select, textarea, [tabindex]')).toBeNull()
  })

  it('describes the loaded summary to screen readers without changing the link name', () => {
    const summary = {
      render: () => (
        <div data-testid="mention-summary">
          stub summary
          <span id="stub-description" data-summary-description className="sr-only">
            Player: Harvey Walters.
          </span>
        </div>
      ),
    }
    renderLiveChip({ summary })
    const link = chipLink()
    focusAsKeyboard(link)

    const describedBy = link.getAttribute('aria-describedby')
    expect(describedBy).toBe('stub-description')
    const description = document.getElementById(describedBy ?? '')
    expect(description).not.toBeNull()
    expect(description).toHaveClass('sr-only')
    expect(link.contains(description)).toBe(false)
    expect(description?.textContent).toBe('Player: Harvey Walters.')
    expect(within(link).getByText('Mr. Knott')).toBeInTheDocument()
  })
})

describe('live mention chip touch popover', () => {
  const panel: OpenPanel = { type: 'item', itemId: 'k1' }

  beforeEach(() => {
    vi.clearAllMocks()
    mockPanelOf.mockReturnValue(panel)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('opens the Popover on tap without navigating or opening a panel', () => {
    renderLiveChip()
    const link = chipLink()

    fireEvent.pointerDown(link, { pointerType: 'touch' })
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    act(() => {
      link.dispatchEvent(event)
    })

    expect(event.defaultPrevented).toBe(true)
    expect(mockOpenPanel).not.toHaveBeenCalled()
    const open = screen.getByRole('link', { name: 'Open Mr. Knott' })
    expect(open).toBeInTheDocument()
    expect(open.getAttribute('href')).toBe(link.getAttribute('href'))
  })

  it('opens the target page from the Popover link and closes on Escape with focus back on the chip', async () => {
    renderLiveChip()
    const link = chipLink()
    link.focus()
    fireEvent.pointerDown(link, { pointerType: 'touch' })
    act(() => {
      link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }))
    })
    const open = screen.getByRole('link', { name: 'Open Mr. Knott' })
    expect(open.getAttribute('href')).toBe('/campaigns/c1/human-npcs/n1?from=active-scene')

    fireEvent.keyDown(open, { key: 'Escape' })

    expect(screen.queryByRole('link', { name: 'Open Mr. Knott' })).not.toBeInTheDocument()
    // Radix returns focus on the next tick (FocusScope unmount in a timeout).
    await waitFor(() => expect(document.activeElement).toBe(link))
  })

  it('never opens the hover card from touch', () => {
    vi.useFakeTimers()
    try {
      renderLiveChip()
      const link = chipLink()

      fireEvent.pointerDown(link, { pointerType: 'touch' })
      fireEvent.pointerEnter(link, { pointerType: 'touch' })
      act(() => {
        vi.advanceTimersByTime(1000)
      })

      expect(screen.queryByTestId('mention-summary')).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})
