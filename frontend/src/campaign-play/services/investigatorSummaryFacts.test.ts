import { describe, expect, it } from 'vitest'

import type { CharacterSheetView } from '@/campaign-play/types/CharacterSheet'
import { investigatorSummaryFacts } from '@/campaign-play/services/investigatorSummaryFacts'

function sheet(overrides: Partial<CharacterSheetView> = {}): CharacterSheetView {
  return {
    schemaVersion: 1,
    identity: { name: 'Harvey Walters', age: 39, gender: null, residence: null, birthplace: null },
    creationMethod: null,
    characteristics: {} as CharacterSheetView['characteristics'],
    characteristicRolls: {},
    ageEffects: { bracket: null, deductions: {}, eduImprovementChecks: [] },
    luckRolls: [],
    occupation: { catalogId: 'doctor', custom: null, formulaCharacteristics: [], skillChoices: [], name: 'Doctor of Medicine', creditRatingMin: null, creditRatingMax: null, isCustom: false, formulaId: null, quickFireCreditRating: null },
    skills: [],
    quickFire: { values: [], personalInterests: [] },
    backstory: { myStory: null, personalDescription: null, traits: null, ideologyAndBeliefs: null, injuriesAndScars: null, significantPeople: null, phobiasAndManias: null, meaningfulLocations: null, arcaneTomesAndSpells: null, treasuredPossessions: null, encountersWithStrangeEntities: null },
    keyConnection: null,
    weapons: [],
    gear: null,
    derived: {
      luck: 65,
      idea: null,
      know: null,
      hitPoints: 12,
      magicPoints: 12,
      sanity: { current: 55, maximum: 99 },
      dodge: null,
      movementRate: null,
      damageBonus: null,
      build: null,
      occupationPoints: null,
      personalInterestPoints: null,
      creditRating: null,
      wealth: null,
    },
    rollRecords: [],
    locks: { creationMethod: false, ageBracket: false, edu: false },
    rerollGrants: [],
    ...overrides,
  }
}

describe('investigatorSummaryFacts', () => {
  it('lists the rows in order', () => {
    expect(investigatorSummaryFacts(sheet(), 'Harvey Walters', true).map((fact) => fact.label)).toEqual([
      'Player',
      'Occupation',
      'HP',
      'MP',
      'Luck',
      'SAN',
      'This Scene',
    ])
  })

  it('shows the values with "Present"', () => {
    expect(investigatorSummaryFacts(sheet(), 'Harvey Walters', true)).toEqual([
      { label: 'Player', value: 'Harvey Walters' },
      { label: 'Occupation', value: 'Doctor of Medicine' },
      { label: 'HP', value: '12' },
      { label: 'MP', value: '12' },
      { label: 'Luck', value: '65' },
      { label: 'SAN', value: '55 of 99' },
      { label: 'This Scene', value: 'Present' },
    ])
  })

  it('falls back to "Unknown Player" without a player name', () => {
    expect(investigatorSummaryFacts(sheet(), null, true)[0]).toEqual({ label: 'Player', value: 'Unknown Player' })
  })

  it('falls back to the custom Occupation name', () => {
    const custom = sheet({
      occupation: { catalogId: null, custom: { name: 'Antiquarian', formulaId: null, skills: [], creditRatingMin: null, creditRatingMax: null }, formulaCharacteristics: [], skillChoices: [], name: null, creditRatingMin: null, creditRatingMax: null, isCustom: true, formulaId: null, quickFireCreditRating: null },
    })

    expect(investigatorSummaryFacts(custom, 'Harvey Walters', true)[1]).toEqual({ label: 'Occupation', value: 'Antiquarian' })
  })

  it('leaves nulls for missing values and "Not present" off scene', () => {
    const empty = sheet({
      occupation: null,
      derived: { luck: null, idea: null, know: null, hitPoints: null, magicPoints: null, sanity: { current: null, maximum: null }, dodge: null, movementRate: null, damageBonus: null, build: null, occupationPoints: null, personalInterestPoints: null, creditRating: null, wealth: null },
    })

    expect(investigatorSummaryFacts(empty, null, false)).toEqual([
      { label: 'Player', value: 'Unknown Player' },
      { label: 'Occupation', value: null },
      { label: 'HP', value: null },
      { label: 'MP', value: null },
      { label: 'Luck', value: null },
      { label: 'SAN', value: null },
      { label: 'This Scene', value: 'Not present' },
    ])
  })

  it('has no presence row while the Scene is Prepared', () => {
    expect(investigatorSummaryFacts(sheet(), 'Harvey Walters', null).map((fact) => fact.label)).not.toContain('This Scene')
  })

  it('shows "not set" for SAN while its maximum is missing', () => {
    const missingMaximum = sheet({ derived: { ...sheet().derived, sanity: { current: 55, maximum: null } } })

    expect(investigatorSummaryFacts(missingMaximum, 'Harvey Walters', true).find((fact) => fact.label === 'SAN')).toEqual({ label: 'SAN', value: null })
  })
})
