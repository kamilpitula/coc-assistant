import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { NoActiveScene } from './no-active-scene'

vi.mock('@tanstack/react-router', async () => (await import('@/shared/test-support/routerMock')).routerMock)

// specs/scene-play/ux.md section 4.3.
describe('NoActiveScene', () => {
  it('tells a Player that no Scene is being played, with the way back', () => {
    render(<NoActiveScene campaignId="c1" isKeeper={false} />)

    expect(screen.getByRole('heading', { level: 1, name: 'No Active Scene' })).toBeInTheDocument()
    expect(screen.getByText('No Scene is being played right now.')).toBeInTheDocument()
    expect(screen.queryByText('Start a Scene from its page in a Scenario.')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to your Campaign' })).toHaveAttribute('href', '/campaigns/c1')
  })

  it('tells the Keeper where a Scene is started', () => {
    render(<NoActiveScene campaignId="c1" isKeeper />)

    expect(screen.getByText('Start a Scene from its page in a Scenario.')).toBeInTheDocument()
  })

  it('has a focusable heading, so focus can go there after a finish', () => {
    render(<NoActiveScene campaignId="c1" isKeeper />)

    expect(screen.getByRole('heading', { level: 1 })).toHaveAttribute('tabindex', '-1')
  })

  // specs/scene-play/ux.md section 25.2 (SPL-UX-82, SPL-A11Y-31): the unsaved-notes Alert after the heading.
  it('shows the unsaved-notes Alert with the Scene page link directly after the heading', () => {
    render(<NoActiveScene campaignId="c1" isKeeper unsavedNotes={{ title: 'The Corbitt House', scenarioId: 'p1', sceneId: 's1' }} />)

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent("Your latest Keeper notes weren't saved.")
    const link = screen.getByRole('link', { name: 'Open The Corbitt House in Scenario' })
    expect(alert).toContainElement(link)
    expect(link).toHaveAttribute('href', '/campaigns/c1/scenarios/p1/scenes/s1')
    const heading = screen.getByRole('heading', { level: 1, name: 'No Active Scene' })
    expect(heading.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('shows no Alert without unsaved notes', () => {
    render(<NoActiveScene campaignId="c1" isKeeper />)

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
