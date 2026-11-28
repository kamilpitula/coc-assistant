import assert from 'node:assert/strict'
import { join } from 'node:path'
import { describe, it } from 'node:test'

import {
  MINIMUM_FREE_MEMORY_BYTES,
  checkBackendBuild,
  checkBrowsers,
  checkCertificate,
  checkDatabase,
  checkDependencies,
  checkDocker,
  checkMemory,
  checkPorts,
  doctorExitCode,
  formatReport,
  localDbInstanceName,
  requiredBrowserDirectories,
  resolveBrowsersPath,
} from './doctorChecks.ts'

describe('checkDependencies', () => {
  it('fails with npm ci as the fix when e2e/node_modules is missing', () => {
    assert.equal(checkDependencies(true).status, 'ok')
    const missing = checkDependencies(false)
    assert.equal(missing.status, 'fail')
    assert.equal(missing.fix, 'npm ci --prefix e2e')
  })
})

describe('resolveBrowsersPath', () => {
  const core = join('e2e', 'node_modules', 'playwright-core')

  it('uses LOCALAPPDATA on Windows, not the Linux cache path', () => {
    const path = resolveBrowsersPath('win32', { LOCALAPPDATA: 'C:\\Users\\k\\AppData\\Local' }, 'C:\\Users\\k', core)
    assert.equal(path, join('C:\\Users\\k\\AppData\\Local', 'ms-playwright'))
  })

  it('uses the Library cache on macOS and the XDG cache elsewhere', () => {
    assert.equal(resolveBrowsersPath('darwin', {}, '/Users/k', core), join('/Users/k', 'Library', 'Caches', 'ms-playwright'))
    assert.equal(resolveBrowsersPath('linux', {}, '/home/k', core), join('/home/k', '.cache', 'ms-playwright'))
    assert.equal(resolveBrowsersPath('linux', { XDG_CACHE_HOME: '/cache' }, '/home/k', core), join('/cache', 'ms-playwright'))
  })

  it('honours PLAYWRIGHT_BROWSERS_PATH, with 0 meaning the package-local browsers', () => {
    assert.equal(resolveBrowsersPath('win32', { PLAYWRIGHT_BROWSERS_PATH: 'D:\\pw' }, 'C:\\Users\\k', core), 'D:\\pw')
    assert.equal(resolveBrowsersPath('linux', { PLAYWRIGHT_BROWSERS_PATH: '0' }, '/home/k', core), join(core, '.local-browsers'))
  })
})

describe('requiredBrowserDirectories', () => {
  it('names the chromium and headless-shell builds and ignores other browsers', () => {
    const directories = requiredBrowserDirectories([
      { name: 'chromium', revision: '1243' },
      { name: 'chromium-headless-shell', revision: '1243' },
      { name: 'firefox', revision: '1500' },
    ])
    assert.deepEqual(directories, ['chromium-1243', 'chromium_headless_shell-1243'])
  })
})

describe('checkBrowsers', () => {
  const required = ['chromium-1243', 'chromium_headless_shell-1243']

  it('passes when every required build is present', () => {
    assert.equal(checkBrowsers('/pw', required, () => true).status, 'ok')
  })

  it('names the missing build and the install command', () => {
    const result = checkBrowsers('/pw', required, (directory) => directory.endsWith('chromium-1243'))
    assert.equal(result.status, 'fail')
    assert.ok(result.detail.includes('chromium_headless_shell-1243'))
    assert.ok(result.fix?.includes('playwright install chromium'))
  })

  it('fails pointing at npm ci when the installed Playwright is unknown', () => {
    assert.equal(checkBrowsers('/pw', undefined, () => true).fix, 'npm ci --prefix e2e')
  })
})

describe('checkCertificate', () => {
  it('passes with the password file as the source when the env var is unset', () => {
    const result = checkCertificate(true, { found: true, password: 'p', source: 'file' })
    assert.equal(result.status, 'ok')
    assert.ok(result.detail.includes('dev-cert.password'))
  })

  it('fails on a missing PFX or a missing password', () => {
    assert.equal(checkCertificate(false, { found: true, password: 'p', source: 'env' }).status, 'fail')
    const noPassword = checkCertificate(true, { found: false, problem: 'no password' })
    assert.equal(noPassword.status, 'fail')
    assert.equal(noPassword.detail, 'no password')
  })
})

describe('checkBackendBuild', () => {
  it('fails with build:backend as the fix when the API is not built', () => {
    assert.equal(checkBackendBuild(true).status, 'ok')
    assert.equal(checkBackendBuild(false).fix, 'npm run build:backend --prefix e2e')
  })
})

describe('checkDocker', () => {
  it('passes only on a zero exit from docker info', () => {
    assert.equal(checkDocker(0).status, 'ok')
    assert.equal(checkDocker(1).status, 'fail')
    assert.equal(checkDocker(null).status, 'fail')
  })
})

describe('checkDatabase', () => {
  it('passes for a configured server without probing LocalDB', () => {
    assert.equal(checkDatabase(undefined, null).status, 'ok')
  })

  it('checks the LocalDB instance', () => {
    assert.equal(checkDatabase('(localdb)\\mssqllocaldb', 0).status, 'ok')
    assert.equal(checkDatabase('(localdb)\\mssqllocaldb', 1).status, 'fail')
  })
})

describe('localDbInstanceName', () => {
  it('strips the (localdb) prefix', () => {
    assert.equal(localDbInstanceName('(localdb)\\mssqllocaldb'), 'mssqllocaldb')
    assert.equal(localDbInstanceName('(LocalDB)\\MSSQLLocalDB'), 'MSSQLLocalDB')
  })
})

describe('checkPorts', () => {
  const taken = [{ name: 'api', port: 5059 }]

  it('passes when the ports are free or reuse is on', () => {
    assert.equal(checkPorts([], false).status, 'ok')
    assert.equal(checkPorts(taken, true).status, 'ok')
  })

  it('warns, without failing, when a port is taken', () => {
    const result = checkPorts(taken, false)
    assert.equal(result.status, 'warn')
    assert.ok(result.detail.includes('5059 (api)'))
  })
})

describe('checkMemory', () => {
  it('warns below the floor and passes at it', () => {
    assert.equal(checkMemory(MINIMUM_FREE_MEMORY_BYTES).status, 'ok')
    assert.equal(checkMemory(MINIMUM_FREE_MEMORY_BYTES - 1).status, 'warn')
  })
})

describe('formatReport and doctorExitCode', () => {
  it('reports a runnable verdict and exit 0 when nothing fails', () => {
    const results = [checkDocker(0), checkMemory(0)]
    assert.ok(formatReport(results).includes('VERDICT: E2E can run here.'))
    assert.equal(doctorExitCode(results), 0)
  })

  it('counts failures, prints each fix, and exits 1', () => {
    const results = [checkDocker(1), checkDependencies(false)]
    const report = formatReport(results)
    assert.ok(report.includes('cannot run here yet (2 failing)'))
    assert.ok(report.includes('fix: npm ci --prefix e2e'))
    assert.equal(doctorExitCode(results), 1)
  })
})
