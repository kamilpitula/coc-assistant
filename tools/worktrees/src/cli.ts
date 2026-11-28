/**
 * Agent worktree housekeeping. Run from the repository root:
 *   node tools/worktrees/src/cli.ts list                      what prune would do (default)
 *   node tools/worktrees/src/cli.ts prune                     remove clean, idle agent worktrees
 *   node tools/worktrees/src/cli.ts release <path> [--commit-wip]
 *                                                            free the branch an interrupted agent holds
 * Add `--min-idle-hours <n>` to list or prune (default 12). Thin wiring over `worktrees.ts`.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

import {
  DEFAULT_MIN_IDLE_HOURS,
  decidePrune,
  formatPruneRow,
  parseWorktreeList,
  planRelease,
  type Worktree,
  type WorktreeFacts,
} from './worktrees.ts'

function git(args: string[], cwd?: string): { ok: boolean; output: string } {
  const result = spawnSync('git', cwd ? ['-C', cwd, ...args] : args, { encoding: 'utf-8' })
  return { ok: result.status === 0, output: `${result.stdout ?? ''}${result.stderr ?? ''}`.trim() }
}

function listWorktrees(): Worktree[] {
  return parseWorktreeList(spawnSync('git', ['worktree', 'list', '--porcelain'], { encoding: 'utf-8' }).stdout)
}

function idleHours(worktreePath: string): number {
  const gitDir = git(['rev-parse', '--absolute-git-dir'], worktreePath).output
  const stamps = ['index', 'HEAD', join('logs', 'HEAD')]
    .map((file) => join(gitDir, file))
    .filter((file) => existsSync(file))
    .map((file) => statSync(file).mtimeMs)
  const lastActivity = stamps.length > 0 ? Math.max(...stamps) : 0
  return (Date.now() - lastActivity) / 3_600_000
}

function factsFor(worktree: Worktree): WorktreeFacts {
  // --no-optional-locks stops `git status` refreshing the index, which would reset its mtime.
  const idle = idleHours(worktree.path)
  const status = git(['--no-optional-locks', 'status', '--porcelain'], worktree.path)
  return { dirty: !status.ok || status.output.length > 0, idleHours: idle }
}

function minIdleHours(args: string[]): number {
  const index = args.indexOf('--min-idle-hours')
  if (index === -1) {
    return DEFAULT_MIN_IDLE_HOURS
  }
  const value = Number(args[index + 1])
  if (!Number.isFinite(value) || value < 0) {
    throw new Error('--min-idle-hours needs a non-negative number')
  }
  return value
}

function prune(apply: boolean, idleFloor: number): number {
  if (apply) {
    git(['worktree', 'prune'])
  }
  let failures = 0
  let removable = 0
  for (const worktree of listWorktrees()) {
    if (!existsSync(worktree.path)) {
      continue
    }
    const verdict = decidePrune(worktree, factsFor(worktree), idleFloor)
    console.log(formatPruneRow(worktree, verdict))
    if (verdict.action !== 'remove') {
      continue
    }
    removable += 1
    if (apply) {
      // node_modules paths exceed MAX_PATH on Windows; without longpaths git unregisters and leaves a partial tree.
      const removed = git(['-c', 'core.longpaths=true', 'worktree', 'remove', worktree.path])
      if (!removed.ok) {
        failures += 1
        console.log(`  could not remove: ${removed.output}`)
      }
    }
  }
  console.log(apply ? `Removed ${removable - failures} of ${removable}.` : `${removable} removable; run prune to remove.`)
  return failures > 0 ? 1 : 0
}

function release(target: string | undefined, commitWip: boolean): number {
  if (!target) {
    console.error('usage: release <worktree-path> [--commit-wip]')
    return 2
  }
  const wanted = resolve(target).toLowerCase()
  const worktree = listWorktrees().find((entry) => resolve(entry.path).toLowerCase() === wanted)
  const plan = planRelease(worktree, worktree ? factsFor(worktree).dirty : false, commitWip)
  if ('refused' in plan) {
    console.error(plan.refused)
    return 1
  }
  for (const step of plan.gitSteps) {
    const result = git(step, worktree?.path)
    if (!result.ok) {
      console.error(`git ${step.join(' ')} failed:\n${result.output}`)
      return 1
    }
  }
  const head = git(['rev-parse', '--short', 'HEAD'], worktree?.path).output
  console.log(`Released ${plan.branch} at ${head}. A new agent can now \`git switch ${plan.branch}\`.`)
  return 0
}

function main(args: string[]): number {
  const [command = 'list', ...rest] = args
  if (command === 'list' || command === 'prune') {
    return prune(command === 'prune', minIdleHours(rest))
  }
  if (command === 'release') {
    return release(rest.find((arg) => !arg.startsWith('--')), rest.includes('--commit-wip'))
  }
  console.error(`unknown command ${JSON.stringify(command)}; use list, prune, or release`)
  return 2
}

process.exitCode = main(process.argv.slice(2))
