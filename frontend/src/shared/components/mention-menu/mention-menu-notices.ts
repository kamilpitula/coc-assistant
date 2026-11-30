/** The Mention targets behind the menu: ready, still loading, or failed to load. */
export type MentionTargetsState = 'ready' | 'loading' | 'failed'

export interface MentionMenuNoticeInput {
  sceneShown: number
  restShown: number
  /** The rest of the Campaign before filtering, so the hint knows whether the rest has rows. */
  restTotal: number
  query: string
  targetsState: MentionTargetsState
}

/** The row under "This Scene": empty on a bare "@", all-empty when nothing exists, no-match when typed. */
export type MentionSceneNotice = 'empty' | 'allEmpty' | 'noMatch' | null

export interface MentionMenuNotices {
  sceneNotice: MentionSceneNotice
  /** The muted "Type to search the rest of the Campaign." row after This Scene on a bare "@". */
  hintVisible: boolean
  /** The row in the Investigators subheading while the targets load or after they failed. */
  investigatorsNotice: 'loading' | 'failed' | null
  /** The row under the Rest heading while the targets load or after they failed, typed only. */
  restNotice: 'loading' | 'failed' | null
  /** The single "No matches." row when typed with no match anywhere. */
  noMatchesVisible: boolean
  /** The Rest heading renders only when typed with rest rows or a rest notice. */
  restVisible: boolean
}

function sceneNoticeFor(sceneShown: number, typed: boolean, loaded: boolean, restTotal: number, restShown: number): MentionSceneNotice {
  if (sceneShown > 0) {
    return null
  }
  if (!typed) {
    return loaded && restTotal === 0 ? 'allEmpty' : 'empty'
  }
  return restShown > 0 || !loaded ? 'noMatch' : null
}

function investigatorsNoticeFor(targetsState: MentionTargetsState): 'loading' | 'failed' | null {
  return targetsState === 'ready' ? null : targetsState
}

function restNoticeFor(typed: boolean, targetsState: MentionTargetsState): 'loading' | 'failed' | null {
  if (!typed) {
    return null
  }
  return targetsState === 'ready' ? null : targetsState
}

function hintVisibleFor(typed: boolean, loaded: boolean, restTotal: number): boolean {
  if (typed) {
    return false
  }
  return !(loaded && restTotal === 0)
}

/** Which empty, no-match, hint, loading, and failed rows the menu shows (specs/mentions/ux.md section 4.2, States). */
export function mentionMenuNotices(input: MentionMenuNoticeInput): MentionMenuNotices {
  const typed = input.query !== ''
  const loaded = input.targetsState === 'ready'
  const restNotice = restNoticeFor(typed, input.targetsState)
  return {
    sceneNotice: sceneNoticeFor(input.sceneShown, typed, loaded, input.restTotal, input.restShown),
    hintVisible: hintVisibleFor(typed, loaded, input.restTotal),
    investigatorsNotice: investigatorsNoticeFor(input.targetsState),
    restNotice,
    noMatchesVisible: typed && loaded && input.sceneShown === 0 && input.restShown === 0,
    restVisible: typed && (input.restShown > 0 || restNotice !== null),
  }
}
