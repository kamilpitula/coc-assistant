/** One row of this Scene's Mention material (specs/mentions/ux.md section 4.2). */
export interface MentionCandidate {
  /** Unique within the menu: the target type and id, with the owner for a Handout. */
  key: string
  targetType: 'Investigator' | 'HumanNpc' | 'MythosCreature' | 'Item' | 'Handout'
  targetId: string
  name: string
  /** The muted detail line under the name. */
  detail: string
  ownerType: 'Scene' | 'Item' | null
  ownerId: string | null
}
