/**
 * The dev-cert PFX password: `COC_E2E_CERT_PASSWORD` when non-empty, otherwise the gitignored
 * password file (`.worktreeinclude` copies it into agent worktrees). Shared by the Playwright
 * config, `globalSetup.ts`, and the doctor, so an unset env var alone never reads as missing.
 */
export type CertPasswordResult =
  | { found: true; password: string; source: 'env' | 'file' }
  | { found: false; problem: string }

export function resolveCertPassword(
  envValue: string | undefined,
  readPasswordFile: () => string | undefined,
  passwordFilePath: string,
): CertPasswordResult {
  const fromEnv = envValue?.trim()
  if (fromEnv) {
    return { found: true, password: fromEnv, source: 'env' }
  }
  const fileContents = readPasswordFile()
  if (fileContents === undefined) {
    return {
      found: false,
      problem: `COC_E2E_CERT_PASSWORD is unset and ${passwordFilePath} does not exist.`,
    }
  }
  const fromFile = fileContents.trim()
  if (!fromFile) {
    return { found: false, problem: `${passwordFilePath} is empty.` }
  }
  return { found: true, password: fromFile, source: 'file' }
}
