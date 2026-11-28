/**
 * `npm run doctor` in e2e/: says whether E2E can run on this machine and how to fix it if not.
 * Run it before deciding E2E "cannot run here". Thin wiring only; the decisions live in
 * `doctorChecks.ts`. Needs no installed dependencies, so it works in a fresh worktree.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { freemem, homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { resolveCertPassword } from './certPassword.ts'
import {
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
  type CheckResult,
  type PlaywrightBrowser,
} from './doctorChecks.ts'
import { E2E_SERVERS } from './e2eServers.ts'
import { resolveLocalDbInstance } from './localDbMemory.ts'
import { resolveReuseServers } from './runSettings.ts'
import { findOccupiedPorts } from './serverPorts.ts'
import { resolveE2eConnectionString } from './sqlServerConnection.ts'

const E2E_DIR = dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = resolve(E2E_DIR, '..')
const PLAYWRIGHT_CORE_DIR = join(E2E_DIR, 'node_modules', 'playwright-core')
const PFX_PATH = join(E2E_DIR, '.certs', 'dev-cert.pfx')
const PFX_PASSWORD_FILE = join(E2E_DIR, '.certs', 'dev-cert.password')
const API_ASSEMBLY = join(REPO_ROOT, 'backend/src/CocAssistant.Api/bin/Debug/net10.0/CocAssistant.Api.dll')

function exitCodeOf(command: string, args: string[]): number | null {
  const result = spawnSync(command, args, { stdio: 'ignore', timeout: 30_000, shell: false })
  return result.error ? null : result.status
}

function readInstalledBrowsers(): PlaywrightBrowser[] | undefined {
  const browsersJson = join(PLAYWRIGHT_CORE_DIR, 'browsers.json')
  if (!existsSync(browsersJson)) {
    return undefined
  }
  return (JSON.parse(readFileSync(browsersJson, 'utf-8')) as { browsers: PlaywrightBrowser[] }).browsers
}

function browserCheck(): CheckResult {
  const browsers = readInstalledBrowsers()
  const browsersPath = resolveBrowsersPath(process.platform, process.env, homedir(), PLAYWRIGHT_CORE_DIR)
  return checkBrowsers(browsersPath, browsers && requiredBrowserDirectories(browsers), existsSync)
}

function certificateCheck(): CheckResult {
  const password = resolveCertPassword(
    process.env.COC_E2E_CERT_PASSWORD,
    () => (existsSync(PFX_PASSWORD_FILE) ? readFileSync(PFX_PASSWORD_FILE, 'utf-8') : undefined),
    PFX_PASSWORD_FILE,
  )
  return checkCertificate(existsSync(PFX_PATH), password)
}

function databaseCheck(): CheckResult {
  const instance = resolveLocalDbInstance(resolveE2eConnectionString())
  const exitCode = instance ? exitCodeOf('sqllocaldb', ['info', localDbInstanceName(instance)]) : null
  return checkDatabase(instance, exitCode)
}

async function main(): Promise<number> {
  const results: CheckResult[] = [
    checkDependencies(existsSync(join(E2E_DIR, 'node_modules', '@playwright', 'test'))),
    browserCheck(),
    certificateCheck(),
    checkBackendBuild(existsSync(API_ASSEMBLY)),
    checkDocker(exitCodeOf('docker', ['info'])),
    databaseCheck(),
    checkPorts(await findOccupiedPorts(E2E_SERVERS), resolveReuseServers()),
    checkMemory(freemem()),
  ]
  console.log(formatReport(results))
  return doctorExitCode(results)
}

process.exitCode = await main()
