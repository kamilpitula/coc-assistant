import { describe, expect, it } from 'vitest'

import { mentionTriggerMatch } from '@/shared/components/mention-menu/mention-trigger'

describe('mentionTriggerMatch', () => {
  it('matches "@" at the start of the text', () => {
    expect(mentionTriggerMatch('@')).toEqual({ leadOffset: 0, matchingString: '', replaceableString: '@' })
  })

  it('matches "@" after a space or an open parenthesis', () => {
    expect(mentionTriggerMatch('Meet @kno')?.matchingString).toBe('kno')
    expect(mentionTriggerMatch('(@kno')?.matchingString).toBe('kno')
  })

  it('matches a query with spaces and punctuation', () => {
    expect(mentionTriggerMatch('@Mr. Knott')?.matchingString).toBe('Mr. Knott')
  })

  it('ignores an "@" inside a word such as an email address', () => {
    expect(mentionTriggerMatch('write@example')).toBeNull()
    expect(mentionTriggerMatch('a@b@c')).toBeNull()
  })

  it('closes on two spaces in a row', () => {
    expect(mentionTriggerMatch('@Mr.  Knott')).toBeNull()
  })

  it('closes past 40 characters', () => {
    expect(mentionTriggerMatch(`@${'a'.repeat(40)}`)?.matchingString).toHaveLength(40)
    expect(mentionTriggerMatch(`@${'a'.repeat(41)}`)).toBeNull()
  })

  it('keeps the replaceable string for insertion', () => {
    expect(mentionTriggerMatch('Meet @kno')).toEqual({ leadOffset: 5, matchingString: 'kno', replaceableString: '@kno' })
  })
})
