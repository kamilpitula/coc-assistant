import { describe, expect, it, vi } from 'vitest'

import { isKeyboardFocus } from '@/shared/components/mention-chip/isKeyboardFocus'

describe('isKeyboardFocus', () => {
  it('is true for :focus-visible', () => {
    const element = document.createElement('a')
    vi.spyOn(element, 'matches').mockImplementation((selector) => selector === ':focus-visible')

    expect(isKeyboardFocus(element)).toBe(true)
  })

  it('is false otherwise, with matches stubbed', () => {
    const element = document.createElement('a')
    vi.spyOn(element, 'matches').mockReturnValue(false)

    expect(isKeyboardFocus(element)).toBe(false)
  })
})
