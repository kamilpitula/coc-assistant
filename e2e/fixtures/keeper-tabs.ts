import { expect, type Page } from '@playwright/test'

/**
 * Opens the path in a second tab as the same signed-in Keeper without a second sign-in flow. MSAL and the account
 * cache live in sessionStorage, which is per-tab, so the Keeper's session is carried into the new tab.
 */
export async function openSecondKeeperTab(page: Page, path: string, headingName: string): Promise<Page> {
  const second = await page.context().newPage()
  const keeperSession = await page.evaluate((): Record<string, string> => {
    const entries: Record<string, string> = {}
    for (let index = 0; index < sessionStorage.length; index += 1) {
      const key = sessionStorage.key(index)
      if (key !== null) {
        entries[key] = sessionStorage.getItem(key) ?? ''
      }
    }
    return entries
  })
  await second.goto('/')
  await second.evaluate((entries: Record<string, string>) => {
    for (const [key, value] of Object.entries(entries)) {
      sessionStorage.setItem(key, value)
    }
  }, keeperSession)
  await second.goto(path)
  await expect(second.getByRole('heading', { level: 1, name: headingName })).toBeVisible()
  return second
}
