/**
 * One row of a Mention summary: the definition-list label with its value, null while missing (specs/mentions/ux.md
 * section 7.4). `clamp` marks the Description row, whose text is clamped to three lines (ux.md section 7.3).
 */
export interface SummaryFact {
  label: string
  value: string | null
  clamp?: boolean
}

/**
 * The screen-reader description of a Mention summary (specs/mentions/ux.md section 7.6): "{label}: {value}." for each
 * fact, with "not set" for a missing value.
 */
export function summaryDescription(facts: readonly SummaryFact[]): string {
  return facts.map((fact) => `${fact.label}: ${fact.value ?? 'not set'}.`).join(' ')
}
