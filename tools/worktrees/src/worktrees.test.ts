import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  decidePrune,
  formatPruneRow,
  isAgentWorktree,
  parseWorktreeList,
  planRelease,
  type Worktree,
} from './worktrees.ts'

const ROOT = 'C:/repo'
const AGENT = `${ROOT}/.claude/worktrees/agent-a28285bbd6415b6a3`

function agent(overrides: Partial<Worktree> = {}): Worktree {
  return { path: AGENT, head: 'abc1234def', branch: 'feature/spl-009', locked: false, ...overrides }
}

describe('parseWorktreeList', () => {
  it('reads paths, heads, branches, detached and locked entries', () => {
    const porcelain = [
      `worktree ${ROOT}`,
      'HEAD 1111111',
      'branch refs/heads/master',
      '',
      `worktree ${AGENT}`,
      'HEAD 2222222',
      'detached',
      'locked claude agent',
      '',
    ].join('\r\n')
    assert.deepEqual(parseWorktreeList(porcelain), [
      { path: ROOT, head: '1111111', branch: 'master', locked: false },
      { path: AGENT, head: '2222222', locked: true },
    ])
  })
})

describe('isAgentWorktree', () => {
  it('matches only .claude/worktrees/agent-* with either slash', () => {
    assert.equal(isAgentWorktree(AGENT), true)
    assert.equal(isAgentWorktree('C:\\repo\\.claude\\worktrees\\agent-x'), true)
    assert.equal(isAgentWorktree(ROOT), false)
    assert.equal(isAgentWorktree(`${ROOT}/.claude/worktrees/other`), false)
  })
})

describe('decidePrune', () => {
  const idle = { dirty: false, idleHours: 48 }

  it('removes a clean, idle, unlocked agent worktree', () => {
    assert.deepEqual(decidePrune(agent(), idle, 12), { action: 'remove' })
  })

  it('keeps the main checkout, locked, dirty, and recently active worktrees', () => {
    assert.equal(decidePrune(agent({ path: ROOT }), idle, 12).action, 'keep')
    assert.equal(decidePrune(agent({ locked: true }), idle, 12).action, 'keep')
    assert.deepEqual(decidePrune(agent(), { dirty: true, idleHours: 48 }, 12), {
      action: 'keep',
      reason: 'has uncommitted or untracked changes',
    })
    assert.deepEqual(decidePrune(agent(), { dirty: false, idleHours: 2 }, 12), {
      action: 'keep',
      reason: 'active 2.0h ago; may be in use',
    })
  })
})

describe('planRelease', () => {
  it('detaches a clean worktree to free its branch', () => {
    assert.deepEqual(planRelease(agent(), false, false), {
      gitSteps: [['switch', '--detach']],
      branch: 'feature/spl-009',
    })
  })

  it('keeps uncommitted work as a WIP commit only with --commit-wip', () => {
    assert.ok('refused' in planRelease(agent(), true, false))
    assert.deepEqual(planRelease(agent(), true, true), {
      gitSteps: [
        ['add', '-A'],
        ['commit', '-m', 'wip: uncommitted work from interrupted agent worktree agent-a28285bbd6415b6a3'],
        ['switch', '--detach'],
      ],
      branch: 'feature/spl-009',
    })
  })

  it('refuses unknown, non-agent, and already detached worktrees', () => {
    assert.ok('refused' in planRelease(undefined, false, false))
    assert.ok('refused' in planRelease(agent({ path: ROOT }), false, false))
    assert.ok('refused' in planRelease(agent({ branch: undefined }), false, false))
  })
})

describe('formatPruneRow', () => {
  it('shows the decision, path, and branch or detached head', () => {
    assert.equal(formatPruneRow(agent(), { action: 'remove' }), `REMOVE     ${AGENT} [feature/spl-009]`)
    assert.ok(formatPruneRow(agent({ branch: undefined }), { action: 'keep', reason: 'locked' }).includes(
      'KEEP (locked)',
    ))
    assert.ok(formatPruneRow(agent({ branch: undefined }), { action: 'remove' }).includes('[detached abc1234]'))
  })
})
