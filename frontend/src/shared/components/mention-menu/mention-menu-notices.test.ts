import { describe, expect, it } from 'vitest'

import { mentionMenuNotices, type MentionMenuNoticeInput } from './mention-menu-notices'

// specs/mentions/ux.md section 4.2 (States): the empty, no-match, hint, loading, and failed rows.
function notices(overrides: Partial<MentionMenuNoticeInput> = {}) {
  return mentionMenuNotices({
    sceneShown: 0,
    restShown: 0,
    restTotal: 0,
    query: '',
    targetsState: 'ready',
    ...overrides,
  })
}

describe('mention menu notices', () => {
  it('shows the empty row and the hint on a bare "@" when this Scene is empty but the rest is not', () => {
    expect(notices({ restTotal: 3 })).toMatchObject({ sceneNotice: 'empty', hintVisible: true, restVisible: false })
  })

  it('shows the empty row and the hint on a bare "@" while the rest still loads', () => {
    expect(notices({ targetsState: 'loading' })).toMatchObject({ sceneNotice: 'empty', hintVisible: true })
  })

  it('shows a single empty row with no hint on a bare "@" when everything is empty and loaded', () => {
    expect(notices()).toMatchObject({ sceneNotice: 'allEmpty', hintVisible: false, restVisible: false })
  })

  it('omits the hint on a bare "@" when this Scene has rows and the loaded rest has none', () => {
    expect(notices({ sceneShown: 2 })).toMatchObject({ sceneNotice: null, hintVisible: false })
  })

  it('keeps the hint on a bare "@" while this Scene has rows and the rest still loads', () => {
    expect(notices({ sceneShown: 2, targetsState: 'loading' })).toMatchObject({ hintVisible: true })
  })

  it('shows the no-match row under This Scene when typed with a match only in the rest', () => {
    expect(notices({ query: 'w', restShown: 2, restTotal: 2 })).toMatchObject({
      sceneNotice: 'noMatch',
      restVisible: true,
      noMatchesVisible: false,
    })
  })

  it('shows a single no-matches row when typed with no match anywhere', () => {
    expect(notices({ query: 'zzz' })).toMatchObject({ sceneNotice: null, noMatchesVisible: true, restVisible: false })
  })

  it('shows the loading rows when typed with no Scene match while the rest still loads', () => {
    const result = notices({ query: 'w', targetsState: 'loading' })

    expect(result).toMatchObject({ sceneNotice: 'noMatch', investigatorsNotice: 'loading', restNotice: 'loading', restVisible: true })
  })

  it('shows the failed rows when typed with no Scene match after the rest failed', () => {
    const result = notices({ query: 'w', targetsState: 'failed' })

    expect(result).toMatchObject({ sceneNotice: 'noMatch', investigatorsNotice: 'failed', restNotice: 'failed', restVisible: true })
  })

  it('shows no loading or failed rows once loaded', () => {
    expect(notices({ query: 'w', restShown: 1, restTotal: 1 })).toMatchObject({ investigatorsNotice: null, restNotice: null })
  })

  it('hides the rest heading on a bare "@" even while loading', () => {
    expect(notices({ targetsState: 'loading' }).restVisible).toBe(false)
  })
})
