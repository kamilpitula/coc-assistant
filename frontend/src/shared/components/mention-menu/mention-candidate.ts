/** The Campaign material a Mention can point at (specs/mentions/spec.md, Mention node). */
export type MentionTargetType = 'Investigator' | 'HumanNpc' | 'MythosCreature' | 'Item' | 'Handout'

/** The owner a Handout Mention names; any other Mention carries no owner. */
export type MentionOwnerType = 'Scene' | 'Item'

/** One row of Mention material: this Scene's or the rest of the Campaign (specs/mentions/ux.md section 4.2). */
export interface MentionCandidate {
  /** Unique within the menu: the target type and id, with the owner for a Handout. */
  key: string
  targetType: MentionTargetType
  targetId: string
  name: string
  /** The muted detail line under the name. */
  detail: string
  ownerType: MentionOwnerType | null
  ownerId: string | null
  /** Which group the row renders under, in menu order. */
  group: 'scene' | 'campaign'
  /** The subheading within the group, in menu order. */
  subheading: string
}
