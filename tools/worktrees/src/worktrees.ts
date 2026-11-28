/**
 * Decisions for the agent-worktree tool: which `.claude/worktrees/agent-*` checkouts are safe to
 * remove, and how to free a branch an interrupted agent left checked out. Pure functions; the
 * CLI gathers git facts. Nothing here forces: `git worktree remove` without `--force` already
 * refuses a checkout with changes, and removing a worktree never deletes its branch.
 */

export interface Worktree {
  path: string
  head: string
  branch?: string
  locked: boolean
}

export interface WorktreeFacts {
  dirty: boolean
  idleHours: number
}

export type PruneVerdict = { action: 'remove' } | { action: 'keep'; reason: string }

export type ReleasePlan = { gitSteps: string[][]; branch: string } | { refused: string }

/** Default idle time before a clean agent worktree counts as finished rather than in use. */
export const DEFAULT_MIN_IDLE_HOURS = 12

const AGENT_WORKTREE = /[\\/]\.claude[\\/]worktrees[\\/]agent-[^\\/]+[\\/]?$/

function applyLine(current: Partial<Worktree>, line: string): void {
  if (line.startsWith('HEAD ')) {
    current.head = line.slice('HEAD '.length)
  } else if (line.startsWith('branch ')) {
    current.branch = line.slice('branch '.length).replace(/^refs\/heads\//, '')
  } else if (line === 'locked' || line.startsWith('locked ')) {
    current.locked = true
  }
}

/** Parses `git worktree list --porcelain`. */
export function parseWorktreeList(porcelain: string): Worktree[] {
  const worktrees: Worktree[] = []
  for (const block of porcelain.split(/\r?\n\r?\n/)) {
    const lines = block.split(/\r?\n/).filter(Boolean)
    const first = lines[0]
    if (!first?.startsWith('worktree ')) {
      continue
    }
    const current: Partial<Worktree> = { path: first.slice('worktree '.length), head: '', locked: false }
    lines.slice(1).forEach((line) => applyLine(current, line))
    worktrees.push(current as Worktree)
  }
  return worktrees
}

export function isAgentWorktree(path: string): boolean {
  return AGENT_WORKTREE.test(path)
}

export function decidePrune(worktree: Worktree, facts: WorktreeFacts, minIdleHours: number): PruneVerdict {
  if (!isAgentWorktree(worktree.path)) {
    return { action: 'keep', reason: 'not an agent worktree' }
  }
  if (worktree.locked) {
    return { action: 'keep', reason: 'locked' }
  }
  if (facts.dirty) {
    return { action: 'keep', reason: 'has uncommitted or untracked changes' }
  }
  if (facts.idleHours < minIdleHours) {
    return { action: 'keep', reason: `active ${facts.idleHours.toFixed(1)}h ago; may be in use` }
  }
  return { action: 'remove' }
}

/**
 * Frees the branch held by an interrupted agent's worktree so a replacement agent can
 * `git switch` to it. Uncommitted work is kept as a WIP commit only when asked.
 */
export function planRelease(worktree: Worktree | undefined, dirty: boolean, commitWip: boolean): ReleasePlan {
  if (!worktree) {
    return { refused: 'not a registered worktree; see `git worktree list`' }
  }
  if (!isAgentWorktree(worktree.path)) {
    return { refused: `${worktree.path} is not an agent worktree; release only touches .claude/worktrees/agent-*` }
  }
  if (!worktree.branch) {
    return { refused: `${worktree.path} is already detached at ${worktree.head}; no branch to release` }
  }
  if (dirty && !commitWip) {
    return {
      refused:
        `${worktree.path} has uncommitted changes. Re-run with --commit-wip to keep them as a WIP commit ` +
        `on ${worktree.branch}, or commit them yourself.`,
    }
  }
  const name = worktree.path.split(/[\\/]/).filter(Boolean).pop()
  const wipSteps = dirty
    ? [['add', '-A'], ['commit', '-m', `wip: uncommitted work from interrupted agent worktree ${name}`]]
    : []
  return { gitSteps: [...wipSteps, ['switch', '--detach']], branch: worktree.branch }
}

export function formatPruneRow(worktree: Worktree, verdict: PruneVerdict): string {
  const target = worktree.branch ?? `detached ${worktree.head.slice(0, 7)}`
  const decision = verdict.action === 'remove' ? 'REMOVE' : `KEEP (${verdict.reason})`
  return `${decision.padEnd(10)} ${worktree.path} [${target}]`
}
