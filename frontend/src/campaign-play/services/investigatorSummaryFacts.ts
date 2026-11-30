import type { CharacterSheetView } from '@/campaign-play/types/CharacterSheet'
import type { SummaryFact } from '@/shared/components/mention-chip/mentionSummaryText'

function displayNumber(value: number | null): string | null {
  return value === null ? null : String(value)
}

function displaySanity(sanity: { current: number | null; maximum: number | null }): string | null {
  return sanity.current === null || sanity.maximum === null ? null : `${sanity.current} of ${sanity.maximum}`
}

/**
 * The Investigator rows of a Mention summary (specs/mentions/ux.md section 7.4): the Player's name, the Occupation, the
 * Character Sheet's single values for Hit Points, Magic Points, and Luck, Sanity as "{current} of {maximum}", and whether
 * the Investigator is present in this Scene (`docs/game-rules/coc7_character_creation_and_development_rules.md` sections
 * 5.2-5.5 and 13). No presence row while the Scene is Prepared, when `present` is null.
 */
export function investigatorSummaryFacts(sheet: CharacterSheetView, playerName: string | null, present: boolean | null): SummaryFact[] {
  const { derived } = sheet
  const facts: SummaryFact[] = [
    { label: 'Player', value: playerName ?? 'Unknown Player' },
    { label: 'Occupation', value: sheet.occupation?.name ?? sheet.occupation?.custom?.name ?? null },
    { label: 'HP', value: displayNumber(derived.hitPoints) },
    { label: 'MP', value: displayNumber(derived.magicPoints) },
    { label: 'Luck', value: displayNumber(derived.luck) },
    { label: 'SAN', value: displaySanity(derived.sanity) },
  ]
  if (present !== null) {
    facts.push({ label: 'This Scene', value: present ? 'Present' : 'Not present' })
  }
  return facts
}
