/**
 * Decisions for `npm run doctor`: each check turns an observed fact into ok, warn, or fail with
 * a fix. `doctor.ts` only gathers the facts. A fail means the suite cannot start; a warn means
 * it can start but may be slow, flaky, or refused by the run wrapper.
 */
import { join } from 'node:path'

import type { CertPasswordResult } from './certPassword.ts'
import type { E2eServer } from './e2eServers.ts'

export type CheckStatus = 'ok' | 'warn' | 'fail'

export interface CheckResult {
  name: string
  status: CheckStatus
  detail: string
  fix?: string
}

export interface PlaywrightBrowser {
  name: string
  revision: string
}

/** Below this much free RAM, LocalDB, Docker, the API, Vite, and Chromium starve each other. */
export const MINIMUM_FREE_MEMORY_BYTES = 3 * 1024 ** 3

const REQUIRED_BROWSERS = ['chromium', 'chromium-headless-shell']

export function checkDependencies(installed: boolean): CheckResult {
  return installed
    ? { name: 'e2e dependencies', status: 'ok', detail: 'e2e/node_modules has @playwright/test' }
    : {
        name: 'e2e dependencies',
        status: 'fail',
        detail: 'e2e/node_modules is missing (a fresh worktree has none)',
        fix: 'npm ci --prefix e2e',
      }
}

/** Where Playwright looks for browsers, mirroring its own lookup rules per platform. */
export function resolveBrowsersPath(
  platform: NodeJS.Platform,
  env: Record<string, string | undefined>,
  home: string,
  playwrightCoreDir: string,
): string {
  const configured = env.PLAYWRIGHT_BROWSERS_PATH
  if (configured === '0') {
    return join(playwrightCoreDir, '.local-browsers')
  }
  if (configured) {
    return configured
  }
  if (platform === 'win32') {
    return join(env.LOCALAPPDATA ?? join(home, 'AppData', 'Local'), 'ms-playwright')
  }
  if (platform === 'darwin') {
    return join(home, 'Library', 'Caches', 'ms-playwright')
  }
  return join(env.XDG_CACHE_HOME ?? join(home, '.cache'), 'ms-playwright')
}

/** Directory names of the browser builds the installed Playwright needs, e.g. `chromium-1243`. */
export function requiredBrowserDirectories(browsers: readonly PlaywrightBrowser[]): string[] {
  return browsers
    .filter((browser) => REQUIRED_BROWSERS.includes(browser.name))
    .map((browser) => `${browser.name.replace(/-/g, '_')}-${browser.revision}`)
}

export function checkBrowsers(
  browsersPath: string,
  requiredDirectories: readonly string[] | undefined,
  isPresent: (directory: string) => boolean,
): CheckResult {
  const name = 'Playwright browsers'
  if (!requiredDirectories) {
    return { name, status: 'fail', detail: 'unknown until e2e dependencies are installed', fix: 'npm ci --prefix e2e' }
  }
  const missing = requiredDirectories.filter((directory) => !isPresent(join(browsersPath, directory)))
  if (missing.length === 0) {
    return { name, status: 'ok', detail: `${requiredDirectories.join(', ')} in ${browsersPath}` }
  }
  return {
    name,
    status: 'fail',
    detail: `${missing.join(', ')} not found in ${browsersPath}`,
    fix: 'npx --prefix e2e playwright install chromium',
  }
}

export function checkCertificate(pfxExists: boolean, password: CertPasswordResult): CheckResult {
  const name = 'dev certificate'
  const fix = 'see docs/e2e/authenticated-harness.md, "Export the dev certificate"'
  if (!pfxExists) {
    return { name, status: 'fail', detail: 'e2e/.certs/dev-cert.pfx is missing', fix }
  }
  if (!password.found) {
    return { name, status: 'fail', detail: password.problem, fix }
  }
  const source = password.source === 'env' ? 'COC_E2E_CERT_PASSWORD' : 'e2e/.certs/dev-cert.password'
  return { name, status: 'ok', detail: `PFX present; password from ${source}` }
}

export function checkBackendBuild(apiAssemblyExists: boolean): CheckResult {
  return apiAssemblyExists
    ? { name: 'backend build', status: 'ok', detail: 'CocAssistant.Api.dll is built' }
    : {
        name: 'backend build',
        status: 'fail',
        detail: 'the API is not built, so the --no-build EF migrations in globalSetup fail',
        fix: 'npm run build:backend --prefix e2e',
      }
}

export function checkDocker(dockerInfoExitCode: number | null): CheckResult {
  return dockerInfoExitCode === 0
    ? { name: 'Docker', status: 'ok', detail: 'the daemon responds (needed for mock OIDC)' }
    : {
        name: 'Docker',
        status: 'fail',
        detail: 'the Docker daemon does not respond (docker info failed)',
        fix: 'start Docker Desktop; this needs the human',
      }
}

/** `sqllocaldb info` takes the bare instance name: `(localdb)\mssqllocaldb` -> `mssqllocaldb`. */
export function localDbInstanceName(serverInstance: string): string {
  return serverInstance.replace(/^\(localdb\)\\/i, '')
}

export function checkDatabase(localDbInstance: string | undefined, localDbInfoExitCode: number | null): CheckResult {
  const name = 'database'
  if (!localDbInstance) {
    return { name, status: 'ok', detail: 'uses COC_SQLSERVER_CONNECTION' }
  }
  return localDbInfoExitCode === 0
    ? { name, status: 'ok', detail: `LocalDB instance ${localDbInstance} exists` }
    : {
        name,
        status: 'fail',
        detail: `LocalDB instance ${localDbInstance} is not available`,
        fix: 'install SQL Server Express LocalDB or set COC_SQLSERVER_CONNECTION; this needs the human',
      }
}

export function checkPorts(occupied: readonly E2eServer[], reuseServers: boolean): CheckResult {
  const name = 'ports'
  if (occupied.length === 0) {
    return { name, status: 'ok', detail: 'E2E ports are free' }
  }
  const taken = occupied.map((server) => `${server.port} (${server.name})`).join(', ')
  if (reuseServers) {
    return { name, status: 'ok', detail: `reusing running servers on ${taken}` }
  }
  return {
    name,
    status: 'warn',
    detail: `${taken} already in use, so npm test will refuse to start; another E2E run may be active`,
    fix: 'wait for the other run; never stop a process you did not start',
  }
}

export function checkMemory(freeBytes: number): CheckResult {
  const freeGb = (freeBytes / 1024 ** 3).toFixed(1)
  return freeBytes >= MINIMUM_FREE_MEMORY_BYTES
    ? { name: 'free memory', status: 'ok', detail: `${freeGb} GB free` }
    : {
        name: 'free memory',
        status: 'warn',
        detail: `${freeGb} GB free; sign-in timeouts are likely memory starvation, not product bugs`,
        fix: 'close other heavy processes; see docs/e2e/authenticated-harness.md troubleshooting',
      }
}

export function formatReport(results: readonly CheckResult[]): string {
  const lines = results.map((result) => {
    const fix = result.fix ? `\n       fix: ${result.fix}` : ''
    return `${result.status.toUpperCase().padEnd(4)}   ${result.name}: ${result.detail}${fix}`
  })
  const failures = results.filter((result) => result.status === 'fail').length
  lines.push(
    failures === 0
      ? 'VERDICT: E2E can run here. Run `npm test -- --retries=0` from e2e/.'
      : `VERDICT: E2E cannot run here yet (${failures} failing). Apply the fixes above and re-run the doctor.`,
  )
  return lines.join('\n')
}

export function doctorExitCode(results: readonly CheckResult[]): number {
  return results.some((result) => result.status === 'fail') ? 1 : 0
}
