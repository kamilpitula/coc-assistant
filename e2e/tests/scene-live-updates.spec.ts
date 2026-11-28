import { test, expect, type Page } from '@playwright/test'

import { newAccount, signIn } from '../fixtures/auth'
import { createCampaignViaUi, issueInviteViaUi } from '../fixtures/campaigns'
import { recordHubFrames } from '../fixtures/hub'
import { joinAsNewPlayer } from '../fixtures/investigators'
import { createScenarioViaUi } from '../fixtures/scenarios'
import {
  createSceneViaUi,
  keeperNotesSection,
  keeperNotesSectionEditor,
  sceneLinks,
  scenesSection,
  sceneTitleField,
} from '../fixtures/scenes'
import { activeScenePath, closeTable, setUpTable, startSceneViaApi } from '../fixtures/scene-play'

/**
 * Traces to specs/scene-play/spec.md, Live updates (`scenes`), the Gherkin scenarios "Scene changes reach the
 * Keeper's other tabs live" and "Keeper notes reach the Keeper's other tabs live", and to specs/scene-play/ux.md
 * section 21.10 (a `scenes` refetch is silent: nothing is announced to the Keeper) and section 25.4 (SPL-UX-80).
 */
test.describe('Scene live updates', () => {
  test('A Scene rename reaches the Keeper other tab live, without reloading and without an announcement, and no Player hears it', async ({
    page,
    browser,
  }) => {
    // Two sign-ins, campaign/Scenario/Scene setup, an invite join, and a rename across tabs: slow on a cold stack.
    test.slow()
    const keeper = newAccount('Keeper')
    await signIn(page, keeper)
    const campaignName = `Scene Live ${keeper.oid.slice(0, 6)}`
    const campaignId = await createCampaignViaUi(page, campaignName)
    const scenarioId = await createScenarioViaUi(page, campaignId, 'The Haunting')
    const scenarioUrl = `/campaigns/${campaignId}/scenarios/${scenarioId}`
    const sceneId = await createSceneViaUi(page, campaignId, scenarioId, 'The Corbitt House')
    const player = await joinAsNewPlayer(browser, await issueInviteViaUi(page, campaignId))
    const playerHub = await recordHubFrames(player.page)

    const tabB = await page.context().newPage()

    try {
      await test.step('the Player has the Campaign open and the Keeper has the Scenario open in two tabs', async () => {
        await player.page.goto(`/campaigns/${campaignId}`)
        await expect(player.page.getByRole('heading', { level: 1, name: campaignName })).toBeVisible()
        // MSAL and the account cache live in sessionStorage, which is per-tab: carry the Keeper's session into the
        // second tab so it opens as the same signed-in account without a second sign-in flow.
        const keeperSession = await page.evaluate(() => {
          const entries: Record<string, string> = {}
          for (let index = 0; index < sessionStorage.length; index += 1) {
            const key = sessionStorage.key(index)
            if (key !== null) {
              entries[key] = sessionStorage.getItem(key) ?? ''
            }
          }
          return entries
        })
        await tabB.goto('/')
        await tabB.evaluate((entries: Record<string, string>) => {
          for (const [key, value] of Object.entries(entries)) {
            sessionStorage.setItem(key, value)
          }
        }, keeperSession)
        await tabB.goto(scenarioUrl)
        await expect(tabB.getByRole('heading', { level: 1, name: 'The Haunting' })).toBeVisible()
        await expect(sceneLinks(tabB)).toHaveText(['The Corbitt House'])
        await tabB.evaluate(() => {
          ;(window as unknown as { __sceneLiveMarker?: boolean }).__sceneLiveMarker = true
        })
      })

      await test.step('the Keeper renames the Scene in the first tab', async () => {
        await page.goto(`${scenarioUrl}/scenes/${sceneId}`)
        await expect(page.getByRole('heading', { level: 1, name: 'The Corbitt House' })).toBeVisible()
        await page.getByRole('button', { name: 'Edit title and location' }).click()
        await sceneTitleField(page).fill('The Corbitt Cellar')
        await page.getByRole('button', { name: 'Save' }).click()
        await expect(page.getByRole('status').filter({ hasText: 'Scene saved.' })).toBeVisible()
        await expect(page.getByRole('heading', { level: 1, name: 'The Corbitt Cellar' })).toBeVisible()
      })

      await test.step('the other tab shows the new title without reloading and announces nothing', async () => {
        await expect(sceneLinks(tabB)).toHaveText(['The Corbitt Cellar'])
        expect(await tabB.evaluate(() => (window as unknown as { __sceneLiveMarker?: boolean }).__sceneLiveMarker)).toBe(
          true,
        )
        await expect(scenesSection(tabB).getByRole('status')).toHaveText('')
      })

      await test.step('no Player receives a live signal about it', async () => {
        expect(playerHub.dataChangedTopics(), 'the live signals the Player received').toEqual([])
      })
    } finally {
      await tabB.close()
      await player.context.close()
    }
  })

  test("Keeper notes reach the Keeper's other tabs live, never replacing typing, and no Player hears them", async ({
    page,
    browser,
  }) => {
    // Two Keeper tabs editing with a sync point, a start, and a connected Player: slow on a cold stack.
    test.slow()
    const table = await setUpTable(page, browser, 'NotesLive')
    const { campaignId } = table.prepared
    await startSceneViaApi(page.request, table.keeperBearer, campaignId, table.prepared.sceneId, [table.harveyId, table.lucyId])
    const playerHub = await recordHubFrames(table.harvey.page)
    await table.harvey.page.goto(`/campaigns/${campaignId}`)
    const activePath = activeScenePath(campaignId)

    /** Opens Run in a second tab as the same Keeper without a second sign-in flow. */
    async function openSecondKeeperTab(): Promise<Page> {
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
      await second.goto(activePath)
      await expect(second.getByRole('heading', { level: 1, name: 'The Corbitt House' })).toBeVisible()
      return second
    }

    await page.goto(activePath)
    await expect(page.getByRole('heading', { level: 1, name: 'The Corbitt House' })).toBeVisible()
    const tabB = await openSecondKeeperTab()

    try {
      await test.step('SPL-UX-80: a save in one tab updates the reading notes in the other tab without reloading', async () => {
        await page.getByRole('button', { name: 'Edit Keeper notes' }).click()
        await keeperNotesSectionEditor(page).click()
        await page.keyboard.type('The key is under the mat.')
        await expect(keeperNotesSection(page).getByText('All changes saved')).toBeVisible()
        await keeperNotesSection(page).getByRole('button', { name: 'Done' }).click()

        await expect(tabB.getByText('The key is under the mat.')).toBeVisible()
      })

      await test.step('SPL-UX-80: typing in the other tab is never replaced, even through its conflict', async () => {
        // Hold the second tab's save so the first tab's save lands first, deterministically.
        let releaseSecondSave: () => void = () => {}
        const secondSaveHeld = new Promise<void>((resolve) => {
          releaseSecondSave = resolve
        })
        await tabB.route('**/keeper-notes', async (route) => {
          if (route.request().method() !== 'PUT') {
            await route.continue()
            return
          }
          await secondSaveHeld
          await route.continue()
        })

        await tabB.getByRole('button', { name: 'Edit Keeper notes' }).click()
        await keeperNotesSectionEditor(tabB).click()
        await tabB.keyboard.type(' plus a candle.')

        await page.getByRole('button', { name: 'Edit Keeper notes' }).click()
        await keeperNotesSectionEditor(page).click()
        await page.keyboard.type(' plus a chalk mark.')
        await expect(keeperNotesSection(page).getByText('All changes saved')).toBeVisible()

        releaseSecondSave()
        const conflict = keeperNotesSection(tabB).getByRole('alert')
        await expect(conflict).toContainText('These Keeper notes were changed in another window.')
        // The seeded notes stay ahead of the typed text; what matters is the typed text survived the live update.
        await expect(keeperNotesSectionEditor(tabB)).toContainText('The key is under the mat. plus a candle.')
        await tabB.unroute('**/keeper-notes')
      })

      await test.step('no Player receives a live signal about the notes', async () => {
        expect(playerHub.dataChangedTopics(), 'the live signals the Player received').toEqual([])
      })
    } finally {
      await tabB.close()
      await closeTable(table)
    }
  })
})
