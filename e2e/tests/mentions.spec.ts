import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test'

import { newAccount, signIn, signInNewContext } from '../fixtures/auth'
import { createCampaignViaUi, issueInviteViaUi } from '../fixtures/campaigns'
import { API_ORIGIN, joinAsNewPlayer, openAndCaptureBearer } from '../fixtures/investigators'
import { itemLinksApiUrl, itemsApiUrl } from '../fixtures/items'
import { humanNpcsApiUrl, mythosCreaturesApiUrl } from '../fixtures/non-player-entities'
import { linksApiUrl } from '../fixtures/scene-links'
import { handoutsApiUrl, textDocument } from '../fixtures/scene-handouts'
import { scenariosApiUrl } from '../fixtures/scenarios'
import { keeperNotesSection, keeperNotesSectionEditor, scenesApiUrl } from '../fixtures/scenes'
import { createApprovedInvestigatorViaApi, createSubmittedInvestigatorViaApi, giveItemViaApi, playSceneViaApi, revealHandoutViaApi, startSceneViaApi } from '../fixtures/scene-play'

/**
 * Traces to specs/mentions/spec.md Scenarios and to specs/mentions/ux.md (PBI-MEN-001):
 * - "The Keeper mentions a linked Non-Player Entity" (MEN-UX-1, 3, 4, 6)
 * - the Mention toolbar button (MEN-UX-5)
 * - "A Mention shows the target's current name" (MEN-UX-6)
 * - "A Mention of a deleted target shows as removed" (MEN-UX-7)
 * - "A save with a Mention of a deleted target is accepted" (MEN-UX-8)
 * - "Mentions are refused outside Scene Keeper notes"
 * - "Mentions never resolve across Campaigns"
 * - the Run surface (specs/scene-play/ux.md section 25)
 * And to PBI-MEN-002:
 * - "This Scene's material is suggested first" (MEN-UX-10, MEN-UX-13, MEN-UX-14)
 * - "Only Approved Investigators can be mentioned" (MEN-UX-2)
 * - "Mention targets are the Keeper's alone"
 * - a Rest Handout grouped by owner (MEN-UX-10)
 * And to PBI-MEN-003:
 * - "Clicking a Mention on the Active Scene opens its side panel" (MEN-UX-11, MEN-A11Y-8)
 * - "Clicking a Mention of unlinked material opens its page" (MEN-UX-11)
 * - "A modifier click and a middle-click open the page in a new tab" (MEN-UX-11)
 * And to PBI-MEN-004:
 * - "Hovering over a Mention shows its summary" (MEN-UX-12, MEN-UX-16, MEN-UX-17)
 * - "A Handout summary shows its Reveal status" (MEN-UX-19)
 * - tapping a Mention on touch (MEN-UX-18)
 * Exceptions: none.
 */

interface MentionTable {
  campaignId: string
  scenarioId: string
  sceneId: string
  scenePath: string
  bearer: string
  npcId: string
  itemId: string
  itemDescription: unknown
  handoutId: string
}

function mentionOf(targetType: string, targetId: string, lastKnownName: string, owner?: { ownerType: string; ownerId: string }): unknown {
  return {
    type: 'mention',
    version: 1,
    targetType,
    targetId,
    lastKnownName,
    ownerType: owner?.ownerType ?? null,
    ownerId: owner?.ownerId ?? null,
  }
}

function paragraphWith(...children: unknown[]): unknown {
  return {
    root: {
      type: 'root',
      version: 1,
      children: [{ type: 'paragraph', version: 1, children }],
    },
  }
}

async function postJson(request: APIRequestContext, url: string, bearer: string, data: unknown, status = 201): Promise<string> {
  const response = await request.post(url, { headers: { Authorization: bearer }, data })
  expect(response.status(), `POST ${url}`).toBe(status)
  return ((await response.json()) as { id: string }).id
}

async function prepareMentionTable(page: Page, label: string): Promise<MentionTable> {
  const keeper = newAccount('Keeper')
  await signIn(page, keeper)
  const campaignId = await createCampaignViaUi(page, `${label} ${keeper.oid.slice(0, 6)}`)
  const bearer = await openAndCaptureBearer(page, `/campaigns/${campaignId}`)
  const request = page.request
  const scenarioId = await postJson(request, scenariosApiUrl(API_ORIGIN, campaignId), bearer, { title: 'The Haunting' })
  const sceneId = await postJson(request, scenesApiUrl(API_ORIGIN, campaignId, scenarioId), bearer, { title: 'The Corbitt House' })
  const npcId = await postJson(request, humanNpcsApiUrl(API_ORIGIN, campaignId), bearer, { name: 'Mr. Knott', age: 62 })
  await postJson(request, linksApiUrl(API_ORIGIN, campaignId, scenarioId, sceneId), bearer, {
    nonPlayerEntity: { type: 'HumanNpc', id: npcId },
    playerFacingName: 'The landlord',
    playerFacingDescription: null,
  })
  const itemDescription = textDocument('A leather diary')
  const itemId = await postJson(request, itemsApiUrl(API_ORIGIN, campaignId), bearer, {
    name: "Walter Corbitt's diary",
    playerFacingDescription: itemDescription,
    keeperNotes: null,
  })
  await postJson(request, itemLinksApiUrl(API_ORIGIN, campaignId, scenarioId, sceneId), bearer, { itemId })
  const handoutId = await postJson(request, handoutsApiUrl(API_ORIGIN, campaignId, scenarioId, sceneId), bearer, {
    kind: 'ReadAloud',
    visibility: 'PlayerFacing',
    title: 'The front door',
    content: textDocument('The door creaks open'),
  })
  return {
    campaignId,
    scenarioId,
    sceneId,
    scenePath: `/campaigns/${campaignId}/scenarios/${scenarioId}/scenes/${sceneId}`,
    bearer,
    npcId,
    itemId,
    itemDescription,
    handoutId,
  }
}

async function saveNotesViaApi(
  request: APIRequestContext,
  campaignId: string,
  scenarioId: string,
  sceneId: string,
  bearer: string,
  notes: unknown,
  notesVersion: number,
): Promise<void> {
  const response = await request.put(scenesApiUrl(API_ORIGIN, campaignId, scenarioId, `/${sceneId}/keeper-notes`), {
    headers: { Authorization: bearer },
    data: { keeperNotes: notes, notesVersion },
  })
  expect(response.status(), 'PUT keeper notes').toBe(200)
}

async function openNotesEditor(page: Page, scenePath: string): Promise<void> {
  await page.goto(scenePath)
  await page.getByRole('button', { name: 'Edit Keeper notes' }).click()
  await expect(keeperNotesSectionEditor(page)).toBeFocused()
}

/**
 * Creates, approves, and returns a valid Investigator for a new Player who joins through the Invite token. One token
 * admits every Player: the Settings page offers "Replace link" instead of a second Invite once one is active.
 */
async function approvedInvestigator(page: Page, browser: Browser, campaignId: string, keeperBearer: string, token: string, name: string): Promise<string> {
  const player = await joinAsNewPlayer(browser, token, name)
  try {
    const playerBearer = await openAndCaptureBearer(player.page, `/campaigns/${campaignId}`)
    return await createApprovedInvestigatorViaApi(page.request, keeperBearer, playerBearer, campaignId, name)
  } finally {
    await player.context.close()
  }
}

interface SummaryTable extends MentionTable {
  harveyId: string
}

/** An Active Scene where the Player-facing "Walter Corbitt's diary" is held by Harvey, and the Keeper notes mention it. */
async function prepareSummaryTable(page: Page, browser: Browser, label: string): Promise<SummaryTable> {
  const table = await prepareMentionTable(page, label)
  const token = await issueInviteViaUi(page, table.campaignId)
  const harveyId = await approvedInvestigator(page, browser, table.campaignId, table.bearer, token, 'Harvey Walters')
  await startSceneViaApi(page.request, table.bearer, table.campaignId, table.sceneId, [harveyId])
  await giveItemViaApi(page.request, table.bearer, table.campaignId, table.itemId, harveyId)
  await saveNotesViaApi(
    page.request,
    table.campaignId,
    table.scenarioId,
    table.sceneId,
    table.bearer,
    paragraphWith(mentionOf('Item', table.itemId, "Walter Corbitt's diary")),
    0,
  )
  return { ...table, harveyId }
}

/** An Active Scene with three Investigators present where the Player-facing "The front door" reached two of them. */
async function prepareRevealTable(page: Page, browser: Browser, label: string): Promise<MentionTable> {
  const table = await prepareMentionTable(page, label)
  const token = await issueInviteViaUi(page, table.campaignId)
  const harveyId = await approvedInvestigator(page, browser, table.campaignId, table.bearer, token, 'Harvey Walters')
  const lucyId = await approvedInvestigator(page, browser, table.campaignId, table.bearer, token, 'Lucy Ward')
  const cyId = await approvedInvestigator(page, browser, table.campaignId, table.bearer, token, 'Cy Hart')
  await startSceneViaApi(page.request, table.bearer, table.campaignId, table.sceneId, [harveyId, lucyId, cyId])
  await revealHandoutViaApi(page.request, table.bearer, table.campaignId, table.handoutId, [harveyId, lucyId])
  await saveNotesViaApi(
    page.request,
    table.campaignId,
    table.scenarioId,
    table.sceneId,
    table.bearer,
    paragraphWith(mentionOf('Handout', table.handoutId, 'The front door', { ownerType: 'Scene', ownerId: table.sceneId })),
    0,
  )
  return table
}

interface ActiveMentionTable extends MentionTable {
  ghoulId: string
}

/** An Active Scene linking "Walter Corbitt's diary", with Keeper notes mentioning it and the unlinked Mythos Creature "Ghoul". */
async function prepareActiveMentionTable(page: Page, browser: Browser, label: string): Promise<ActiveMentionTable> {
  const table = await prepareMentionTable(page, label)
  const ghoulId = await postJson(page.request, mythosCreaturesApiUrl(API_ORIGIN, table.campaignId), table.bearer, { name: 'Ghoul' })
  await saveNotesViaApi(
    page.request,
    table.campaignId,
    table.scenarioId,
    table.sceneId,
    table.bearer,
    paragraphWith(
      { type: 'text', version: 1, text: 'Read ' },
      mentionOf('Item', table.itemId, "Walter Corbitt's diary"),
      { type: 'text', version: 1, text: ' while the ' },
      mentionOf('MythosCreature', ghoulId, 'Ghoul'),
      { type: 'text', version: 1, text: ' watches.' },
    ),
    0,
  )
  await playSceneViaApi(page, browser, table.bearer, table.campaignId, table.sceneId, 'Active')
  return { ...table, ghoulId }
}

test.describe('Mentions in Scene Keeper notes', () => {
  test('The Keeper mentions a linked Non-Player Entity', async ({ page }) => {
    const table = await prepareMentionTable(page, 'Mention')

    await test.step('MEN-UX-1, MEN-UX-3, MEN-UX-4: "@kno" offers "Mr. Knott", and Enter inserts a chip', async () => {
      await openNotesEditor(page, table.scenePath)
      await keeperNotesSectionEditor(page).click()
      await page.keyboard.type('@kno')
      await expect(page.getByRole('listbox', { name: 'Mention suggestions' })).toBeVisible()
      await expect(page.getByRole('option', { name: 'Mr. Knott, Human NPC' })).toBeVisible()
      await page.keyboard.press('Enter')
      await expect(page.getByRole('listbox', { name: 'Mention suggestions' })).toBeHidden()
    })

    await test.step('MEN-UX-5: the toolbar Mention button opens the menu', async () => {
      await page.keyboard.type(' meets ')
      await page.getByRole('button', { name: 'Mention' }).click()
      await expect(page.getByRole('listbox', { name: 'Mention suggestions' })).toBeVisible()
      await page.keyboard.press('Escape')
    })

    await test.step('MEN-UX-6: after "All changes saved" and a reload, the chip shows the target name', async () => {
      await expect(keeperNotesSection(page).getByText('All changes saved')).toBeVisible({ timeout: 15000 })
      await page.reload()
      await expect(page.getByText('Mr. Knott', { exact: true })).toBeVisible()
    })
  })

  test('The Mention menu opens next to the caret', async ({ page }) => {
    const table = await prepareMentionTable(page, 'Caret')
    const tall = {
      root: {
        type: 'root',
        version: 1,
        children: ['Line one', 'Line two', 'Line three', 'Line four', 'Line five', 'Line six'].map((text) => ({
          type: 'paragraph',
          version: 1,
          children: [{ type: 'text', version: 1, text }],
        })),
      },
    }
    await saveNotesViaApi(page.request, table.campaignId, table.scenarioId, table.sceneId, table.bearer, tall, 0)

    await test.step('the listbox sits within a line of the caret, not below the editor', async () => {
      await openNotesEditor(page, table.scenePath)
      await keeperNotesSectionEditor(page).getByText('Line three').click()
      await page.keyboard.type(' @kno')
      const listbox = page.getByRole('listbox', { name: 'Mention suggestions' })
      await expect(listbox).toBeVisible()

      const caret = await page.evaluate(() => {
        const selection = window.getSelection()
        if (!selection || selection.rangeCount === 0) {
          return null
        }
        const rect = selection.getRangeAt(0).getBoundingClientRect()
        return { x: rect.x, top: rect.top, bottom: rect.bottom }
      })
      const menuBox = await listbox.boundingBox()
      expect(caret).not.toBeNull()
      expect(menuBox).not.toBeNull()
      if (caret === null || menuBox === null) {
        return
      }
      // The plugin puts the menu 3px below the caret and flips it the same distance above when there is no room;
      // 24px is one editor line (20px) plus slack. Horizontally the menu left-aligns with the "@" that opens it, up to
      // a short query before the caret ("@kno" measures about 36px); 64px pins it there plus rounding.
      const nearBelow = menuBox.y >= caret.bottom - 4 && menuBox.y <= caret.bottom + 24
      const nearAbove = menuBox.y + menuBox.height >= caret.top - 24 && menuBox.y + menuBox.height <= caret.top + 4
      expect(nearBelow || nearAbove).toBe(true)
      expect(menuBox.x).toBeLessThanOrEqual(caret.x + 4)
      expect(caret.x - menuBox.x).toBeLessThanOrEqual(64)
    })
  })

  test('Backspace and Delete remove a Mention whole, and undo restores it', async ({ page }) => {
    const table = await prepareMentionTable(page, 'Atomic')
    await saveNotesViaApi(
      page.request,
      table.campaignId,
      table.scenarioId,
      table.sceneId,
      table.bearer,
      paragraphWith({ type: 'text', version: 1, text: 'Ask ' }, mentionOf('HumanNpc', table.npcId, 'Mr. Knott'), { type: 'text', version: 1, text: ' soon.' }),
      0,
    )

    await openNotesEditor(page, table.scenePath)
    const editor = keeperNotesSectionEditor(page)
    const chip = () => editor.getByText('Mr. Knott', { exact: true })

    // The DOM selection Lexical maps from a click settles asynchronously; poll for it before keying.
    const domCaret = () =>
      page.evaluate(() => {
        const selection = window.getSelection()
        if (!selection || selection.rangeCount === 0) {
          return null
        }
        return { text: selection.anchorNode?.textContent ?? null, offset: selection.anchorOffset }
      })

    await test.step('MEN-UX-9: a real click before the chip plus Delete removes it whole', async () => {
      const box = await chip().boundingBox()
      expect(box).not.toBeNull()
      await page.mouse.click(box!.x - 2, box!.y + box!.height / 2)
      await page.keyboard.press('Home')
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('ArrowRight')
      // Typing proves the editor caret reached the end of "Ask "; removing the typed letter re-arms it there.
      await page.keyboard.type('X')
      await expect(editor).toContainText('Ask X')
      await page.keyboard.press('Backspace')
      await expect(chip()).toBeVisible()
      await page.keyboard.press('Delete')

      await expect(chip()).toHaveCount(0)
      await expect(keeperNotesSection(page).getByText('Saving...')).toBeVisible({ timeout: 15000 })
      await expect(keeperNotesSection(page).getByText('All changes saved')).toBeVisible({ timeout: 15000 })
      await page.keyboard.press('Control+z')
      await expect(chip()).toBeVisible()
    })

    await test.step('MEN-UX-9: a real click after the chip plus one Backspace removes it whole', async () => {
      const box = await chip().boundingBox()
      expect(box).not.toBeNull()
      // The click lands inside the space after the chip; one ArrowLeft reaches the chip boundary.
      await page.mouse.click(box!.x + box!.width + 2, box!.y + box!.height / 2)
      await expect.poll(domCaret, { timeout: 5000 }).toEqual({ text: ' soon.', offset: 1 })
      await page.keyboard.press('ArrowLeft')
      await expect.poll(domCaret, { timeout: 5000 }).toEqual({ text: ' soon.', offset: 0 })
      await page.keyboard.press('Backspace')

      await expect(chip()).toHaveCount(0)
      await expect(editor).toContainText('Ask')
      await expect(editor).toContainText('soon.')
      await expect(keeperNotesSection(page).getByText('Saving...')).toBeVisible({ timeout: 15000 })
      await expect(keeperNotesSection(page).getByText('All changes saved')).toBeVisible({ timeout: 15000 })
    })
  })

  test('Arrow keys, typing, and Shift+Arrow treat a Mention as one atomic chip', async ({ page }) => {
    const table = await prepareMentionTable(page, 'AtomicKeys')
    await saveNotesViaApi(
      page.request,
      table.campaignId,
      table.scenarioId,
      table.sceneId,
      table.bearer,
      paragraphWith({ type: 'text', version: 1, text: 'Ask ' }, mentionOf('HumanNpc', table.npcId, 'Mr. Knott'), { type: 'text', version: 1, text: ' soon.' }),
      0,
    )

    await openNotesEditor(page, table.scenePath)
    const editor = keeperNotesSectionEditor(page)
    const chip = () => editor.getByText('Mr. Knott', { exact: true })

    // Each arrow press is verified against the DOM caret, so a lost keypress fails loudly instead of cascading.
    const caretText = () =>
      page.evaluate(() => {
        const selection = window.getSelection()
        if (!selection || selection.rangeCount === 0) {
          return null
        }
        return { text: selection.anchorNode?.textContent ?? null, offset: selection.anchorOffset }
      })
    const pressArrowUntil = async (key: 'ArrowLeft' | 'ArrowRight', text: string | null, offset: number) => {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        await page.keyboard.press(key)
        try {
          await expect.poll(caretText, { timeout: 2000 }).toEqual({ text, offset })
          return
        } catch {
          continue
        }
      }
      throw new Error(`caret never reached ${JSON.stringify(text)}@${offset}`)
    }

    await test.step('arrows step over the chip one press each way and typing lands beside it', async () => {
      await page.keyboard.press('End')
      await expect.poll(caretText, { timeout: 5000 }).toEqual({ text: ' soon.', offset: 6 })
      for (let index = 0; index < 6; index += 1) {
        await pressArrowUntil('ArrowLeft', ' soon.', 6 - index - 1)
      }
      await page.keyboard.type('X')
      await expect(editor).toContainText('X soon.')
      await expect(chip()).toBeVisible()

      await pressArrowUntil('ArrowLeft', 'X soon.', 0)
      await pressArrowUntil('ArrowLeft', 'Ask ', 4)
      await page.keyboard.type('Y')
      await expect(editor).toContainText('Ask Y')
      await expect(chip()).toBeVisible()

      await pressArrowUntil('ArrowRight', 'X soon.', 0)
      await page.keyboard.type('!')
      await expect(editor).toContainText('!X soon.')
      await expect(chip()).toBeVisible()
    })

    await test.step('Shift+Arrow selects the chip whole', async () => {
      await page.keyboard.press('Control+a')
      await page.keyboard.press('ArrowLeft')
      await expect.poll(caretText, { timeout: 5000 }).toEqual({ text: 'Ask Y', offset: 0 })
      for (let index = 0; index < 5; index += 1) {
        await page.keyboard.press('ArrowRight')
      }
      await expect.poll(caretText, { timeout: 5000 }).toEqual({ text: 'Ask Y', offset: 5 })
      await page.keyboard.down('Shift')
      await page.keyboard.press('ArrowRight')
      await page.keyboard.up('Shift')
      await page.keyboard.type('Z')

      await expect(chip()).toHaveCount(0)
      await expect(editor).toContainText('Ask YZ!X soon.')
    })
  })

  test('A Mention shows the target current name', async ({ page }) => {
    const table = await prepareMentionTable(page, 'Rename')
    await saveNotesViaApi(
      page.request,
      table.campaignId,
      table.scenarioId,
      table.sceneId,
      table.bearer,
      paragraphWith({ type: 'text', version: 1, text: 'Read ' }, mentionOf('Item', table.itemId, "Walter Corbitt's diary")),
      0,
    )

    await test.step('MEN-UX-6: renaming the Item renames its chip', async () => {
      const renamed = await page.request.put(`${API_ORIGIN}/api/campaigns/${table.campaignId}/items/${table.itemId}`, {
        headers: { Authorization: table.bearer },
        data: { name: "Walter Corbitt's journal", playerFacingDescription: table.itemDescription, keeperNotes: null },
      })
      expect(renamed.status(), 'PUT item').toBe(200)

      await page.goto(table.scenePath)
      await expect(keeperNotesSection(page).getByText("Walter Corbitt's journal", { exact: true })).toBeVisible()
      await expect(keeperNotesSection(page).getByText("Walter Corbitt's diary", { exact: true })).toHaveCount(0)
    })
  })

  test('A Mention of a deleted target shows as removed', async ({ page }) => {
    const table = await prepareMentionTable(page, 'Removed')
    await saveNotesViaApi(page.request, table.campaignId, table.scenarioId, table.sceneId, table.bearer, paragraphWith(mentionOf('HumanNpc', table.npcId, 'Mr. Knott')), 0)

    await test.step('MEN-UX-7: deleting "Mr. Knott" leaves a chip that is not a link', async () => {
      const deleted = await page.request.delete(`${API_ORIGIN}/api/campaigns/${table.campaignId}/human-npcs/${table.npcId}`, {
        headers: { Authorization: table.bearer },
      })
      expect(deleted.status(), 'DELETE human npc').toBe(204)

      await page.goto(table.scenePath)
      await expect(page.getByText('Removed: Mr. Knott')).toBeVisible()
      await expect(page.getByRole('link', { name: 'Removed: Mr. Knott' })).toHaveCount(0)
    })

    await test.step('MEN-UX-20: hovering a Removed chip shows no summary', async () => {
      await page.getByText('Removed: Mr. Knott').hover()
      await expect(page.getByTestId('mention-summary')).toHaveCount(0)
    })
  })

  test('A save with a Mention of a deleted target is accepted', async ({ page }) => {
    const table = await prepareMentionTable(page, 'Stale')
    await saveNotesViaApi(
      page.request,
      table.campaignId,
      table.scenarioId,
      table.sceneId,
      table.bearer,
      paragraphWith(mentionOf('Item', table.itemId, "Walter Corbitt's diary")),
      0,
    )
    const deleted = await page.request.delete(`${API_ORIGIN}/api/campaigns/${table.campaignId}/items/${table.itemId}`, {
      headers: { Authorization: table.bearer },
    })
    expect(deleted.status(), 'DELETE item').toBe(204)

    await test.step('MEN-UX-8: typing more saves without refusing the deleted target', async () => {
      await openNotesEditor(page, table.scenePath)
      await keeperNotesSectionEditor(page).click()
      await page.keyboard.type(' Still there.')
      await expect(keeperNotesSection(page).getByText('All changes saved')).toBeVisible({ timeout: 15000 })
    })
  })

  test('Mentions are refused outside Scene Keeper notes', async ({ page }) => {
    const table = await prepareMentionTable(page, 'Refused')

    await test.step('an Item Keeper notes save with a Mention is refused with 400 and the Item is unchanged', async () => {
      const refused = await page.request.put(`${API_ORIGIN}/api/campaigns/${table.campaignId}/items/${table.itemId}`, {
        headers: { Authorization: table.bearer },
        data: {
          name: "Walter Corbitt's diary",
          playerFacingDescription: table.itemDescription,
          keeperNotes: paragraphWith(mentionOf('HumanNpc', table.npcId, 'Mr. Knott')),
        },
      })
      expect(refused.status(), 'PUT item keeper notes').toBe(400)

      const read = await page.request.get(`${API_ORIGIN}/api/campaigns/${table.campaignId}/items/${table.itemId}`, {
        headers: { Authorization: table.bearer },
      })
      expect(read.status(), 'GET item').toBe(200)
      expect(((await read.json()) as { keeperNotes: unknown }).keeperNotes).toBeNull()
    })
  })

  test('Mentions never resolve across Campaigns', async ({ page }) => {
    const table = await prepareMentionTable(page, 'Isolation')

    await test.step('a Mention of another Campaign Item resolves to null without leaking its name', async () => {
      const created = await page.request.post(`${API_ORIGIN}/api/campaigns`, {
        headers: { Authorization: table.bearer },
        data: { name: 'Other Campaign' },
      })
      expect(created.status(), 'POST campaign').toBe(201)
      const otherCampaignId = ((await created.json()) as { id: string }).id
      const foreignId = await postJson(page.request, itemsApiUrl(API_ORIGIN, otherCampaignId), table.bearer, {
        name: 'Foreign Idol',
        playerFacingDescription: textDocument('An idol'),
        keeperNotes: null,
      })
      await saveNotesViaApi(
        page.request,
        table.campaignId,
        table.scenarioId,
        table.sceneId,
        table.bearer,
        paragraphWith(mentionOf('Item', foreignId, 'Foreign Idol')),
        0,
      )
      const renamed = await page.request.put(`${API_ORIGIN}/api/campaigns/${otherCampaignId}/items/${foreignId}`, {
        headers: { Authorization: table.bearer },
        data: { name: 'Renamed Foreign Idol', playerFacingDescription: textDocument('An idol'), keeperNotes: null },
      })
      expect(renamed.status(), 'PUT foreign item').toBe(200)

      const read = await page.request.get(scenesApiUrl(API_ORIGIN, table.campaignId, table.scenarioId, `/${table.sceneId}`), {
        headers: { Authorization: table.bearer },
      })
      expect(read.status(), 'GET scene').toBe(200)
      const body = await read.text()
      const scene = JSON.parse(body) as { keeperNotesMentions: Array<{ name: string | null }> }
      expect(scene.keeperNotesMentions).toHaveLength(1)
      expect(scene.keeperNotesMentions[0]?.name).toBeNull()
      expect(body).not.toContain('Renamed Foreign Idol')

      await page.goto(table.scenePath)
      await expect(page.getByText('Removed: Foreign Idol')).toBeVisible()
    })
  })

  test('Run shows Mention chips in Keeper notes', async ({ page, browser }) => {
    const keeper = newAccount('Keeper')
    await signIn(page, keeper)
    const campaignId = await createCampaignViaUi(page, `RunMentions ${keeper.oid.slice(0, 6)}`)
    const bearer = await openAndCaptureBearer(page, `/campaigns/${campaignId}`)
    const request = page.request
    const scenarioId = await postJson(request, scenariosApiUrl(API_ORIGIN, campaignId), bearer, { title: 'The Haunting' })
    const sceneId = await postJson(request, scenesApiUrl(API_ORIGIN, campaignId, scenarioId), bearer, { title: 'The Corbitt House' })
    const npcId = await postJson(request, humanNpcsApiUrl(API_ORIGIN, campaignId), bearer, { name: 'Mr. Knott', age: 62 })
    await saveNotesViaApi(
      request,
      campaignId,
      scenarioId,
      sceneId,
      bearer,
      paragraphWith({ type: 'text', version: 1, text: 'Ask ' }, mentionOf('HumanNpc', npcId, 'Mr. Knott')),
      0,
    )

    const invite = await request.post(`${API_ORIGIN}/api/campaigns/${campaignId}/invite`, { headers: { Authorization: bearer } })
    const token = ((await invite.json()) as { token: string }).token
    const player = await joinAsNewPlayer(browser, token, 'Harvey')
    const playerBearer = await openAndCaptureBearer(player.page, `/campaigns/${campaignId}`)
    const harveyId = await createApprovedInvestigatorViaApi(request, bearer, playerBearer, campaignId, 'Harvey Walters')
    await startSceneViaApi(request, bearer, campaignId, sceneId, [harveyId])
    await player.context.close()

    await test.step('the Active Scene shows the Mention chip in reading', async () => {
      await page.goto(`/campaigns/${campaignId}/active-scene`)
      await expect(page.getByText('Mr. Knott')).toBeVisible()
    })
  })

  test("This Scene's material is suggested first", async ({ page }) => {
    const table = await prepareMentionTable(page, 'SuggestedFirst')
    await postJson(page.request, itemsApiUrl(API_ORIGIN, table.campaignId), table.bearer, {
      name: "Walter's ring",
      playerFacingDescription: table.itemDescription,
      keeperNotes: null,
    })

    await test.step('MEN-UX-10, MEN-UX-14: "@walter" lists this Scene before the rest of the Campaign', async () => {
      await openNotesEditor(page, table.scenePath)
      await keeperNotesSectionEditor(page).click()
      await page.keyboard.type('@walter')
      const listbox = page.getByRole('listbox', { name: 'Mention suggestions' })
      await expect(listbox).toBeVisible()
      await expect(
        listbox.getByRole('group', { name: 'This Scene: Items' }).getByRole('option', { name: "Walter Corbitt's diary, Item" }),
      ).toBeVisible()
      await expect(
        listbox.getByRole('group', { name: 'Rest of the Campaign: Items' }).getByRole('option', { name: "Walter's ring, Item" }),
      ).toBeVisible()
      const order = await listbox.evaluate((element) =>
        [...element.querySelectorAll('[role="option"]')].map((row) => row.getAttribute('aria-label')),
      )
      expect(order).toEqual(["Walter Corbitt's diary, Item", "Walter's ring, Item"])
    })

    await test.step('MEN-UX-13: a bare "@" shows only This Scene with the hint', async () => {
      await page.keyboard.press('Escape')
      await page.keyboard.type(' @')
      const listbox = page.getByRole('listbox', { name: 'Mention suggestions' })
      await expect(listbox).toBeVisible()
      await expect(page.getByText('Type to search the rest of the Campaign.')).toBeVisible()
      await expect(page.getByText('Rest of the Campaign', { exact: true })).toHaveCount(0)
    })
  })

  test('Only Approved Investigators can be mentioned', async ({ page, browser }) => {
    const table = await prepareMentionTable(page, 'ApprovedOnly')
    const token = await issueInviteViaUi(page, table.campaignId)
    const harvey = await joinAsNewPlayer(browser, token, 'Harvey')
    const chet = await joinAsNewPlayer(browser, token, 'Chet')
    const lucy = await joinAsNewPlayer(browser, token, 'Lucy')
    const harveyBearer = await openAndCaptureBearer(harvey.page, `/campaigns/${table.campaignId}`)
    const chetBearer = await openAndCaptureBearer(chet.page, `/campaigns/${table.campaignId}`)
    const lucyBearer = await openAndCaptureBearer(lucy.page, `/campaigns/${table.campaignId}`)
    await createApprovedInvestigatorViaApi(page.request, table.bearer, harveyBearer, table.campaignId, 'Harvey Walters')
    const chetId = await createApprovedInvestigatorViaApi(page.request, table.bearer, chetBearer, table.campaignId, 'Chet Owens')
    await createSubmittedInvestigatorViaApi(page.request, lucyBearer, table.campaignId, 'Lucy Ward')

    await test.step('MEN-UX-2: a bare "@" on the Prepared Scene offers the Approved Investigators, never the Submitted one', async () => {
      await openNotesEditor(page, table.scenePath)
      await keeperNotesSectionEditor(page).click()
      await page.keyboard.type('@')
      await expect(page.getByRole('listbox', { name: 'Mention suggestions' })).toBeVisible()
      await expect(page.getByRole('option', { name: 'Harvey Walters, Approved Investigator' })).toBeVisible()
      await expect(page.getByRole('option', { name: 'Chet Owens, Approved Investigator' })).toBeVisible()
      await expect(page.getByRole('option', { name: /Lucy Ward/ })).toHaveCount(0)
    })

    await test.step('MEN-UX-2: on the Active Scene "@ha" offers him under the Rest, "@lu" finds nothing', async () => {
      await startSceneViaApi(page.request, table.bearer, table.campaignId, table.sceneId, [chetId])
      await page.goto(table.scenePath)
      await openNotesEditor(page, table.scenePath)
      await keeperNotesSectionEditor(page).click()
      await page.keyboard.type('@ha')
      await expect(
        page.getByRole('group', { name: 'Rest of the Campaign: Investigators' }).getByRole('option', { name: 'Harvey Walters, Approved Investigator' }),
      ).toBeVisible()
      await page.keyboard.press('Escape')
      await page.keyboard.type(' @lu')
      await expect(page.getByText('No matches.')).toBeVisible()
    })

    await harvey.context.close()
    await chet.context.close()
    await lucy.context.close()
  })

  test("Mention targets are the Keeper's alone", async ({ page, browser }) => {
    const keeper = newAccount('Keeper')
    await signIn(page, keeper)
    const campaignId = await createCampaignViaUi(page, `TargetsAlone ${keeper.oid.slice(0, 6)}`)
    const bearer = await openAndCaptureBearer(page, `/campaigns/${campaignId}`)

    const token = await issueInviteViaUi(page, campaignId)
    const player = await joinAsNewPlayer(browser, token, 'Harvey')
    const playerBearer = await openAndCaptureBearer(player.page, `/campaigns/${campaignId}`)

    const otherKeeper = newAccount('OtherKeeper')
    const other = await signInNewContext(browser, otherKeeper)
    const otherCampaignId = await createCampaignViaUi(other.page, `Other ${otherKeeper.oid.slice(0, 6)}`)
    const otherBearer = await openAndCaptureBearer(other.page, `/campaigns/${otherCampaignId}`)

    await test.step('the Keeper gets 200 with the four lists, a Player and another Campaign Keeper get 404', async () => {
      const targetsUrl = `${API_ORIGIN}/api/campaigns/${campaignId}/mention-targets`
      const keeperAnswer = await page.request.get(targetsUrl, { headers: { Authorization: bearer } })
      expect(keeperAnswer.status(), 'GET mention-targets as Keeper').toBe(200)
      const body = (await keeperAnswer.json()) as {
        investigators: unknown[]
        nonPlayerEntities: unknown[]
        items: unknown[]
        handouts: unknown[]
      }
      expect(Object.keys(body).sort()).toEqual(['handouts', 'investigators', 'items', 'nonPlayerEntities'])

      const playerAnswer = await page.request.get(targetsUrl, { headers: { Authorization: playerBearer } })
      expect(playerAnswer.status(), 'GET mention-targets as Player').toBe(404)
      const otherAnswer = await page.request.get(targetsUrl, { headers: { Authorization: otherBearer } })
      expect(otherAnswer.status(), "GET mention-targets as another Campaign's Keeper").toBe(404)
    })

    await player.context.close()
    await other.context.close()
  })

  test('Clicking a Mention on the Active Scene opens its side panel', async ({ page, browser }) => {
    const table = await prepareActiveMentionTable(page, browser, 'MentionPanel')

    await test.step("MEN-UX-11: clicking the linked Item's Mention opens its side panel and Run stays open", async () => {
      await page.goto(`/campaigns/${table.campaignId}/active-scene`)
      const chip = page.getByRole('link', { name: "Walter Corbitt's diary" })
      await expect(chip).toBeVisible()
      await chip.click()

      const panel = page.getByRole('dialog', { name: "Walter Corbitt's diary" })
      await expect(panel).toBeVisible()
      await expect(page).toHaveURL(new RegExp(`/campaigns/${table.campaignId}/active-scene\\?panel=item&item=${table.itemId}$`))
      await expect(page.getByRole('heading', { name: 'Keeper notes' })).toBeVisible()
    })

    await test.step('MEN-A11Y-8: closing the panel returns focus to the chip', async () => {
      const panel = page.getByRole('dialog', { name: "Walter Corbitt's diary" })
      await panel.getByRole('button', { name: 'Close' }).click()
      await expect(panel).toBeHidden()
      await expect(page.getByRole('link', { name: "Walter Corbitt's diary" })).toBeFocused()
    })
  })

  test('Clicking a Mention of unlinked material opens its page', async ({ page, browser }) => {
    const table = await prepareActiveMentionTable(page, browser, 'MentionPage')

    await test.step('MEN-UX-11: clicking the Ghoul Mention opens the Monster Profile page', async () => {
      await page.goto(`/campaigns/${table.campaignId}/active-scene`)
      await page.getByRole('link', { name: 'Ghoul' }).click()

      await expect(page).toHaveURL(new RegExp(`/campaigns/${table.campaignId}/mythos-creatures/${table.ghoulId}\\?from=active-scene$`))
      await expect(page.getByRole('heading', { level: 1, name: 'Ghoul' })).toBeVisible()
      await expect(page.getByRole('link', { name: 'Back to The Corbitt House' })).toBeVisible()
    })
  })

  test('A modifier click and a middle-click open the page in a new tab', async ({ page, browser }) => {
    const table = await prepareActiveMentionTable(page, browser, 'MentionTab')
    const itemPage = new RegExp(`/campaigns/${table.campaignId}/items/${table.itemId}\\?from=active-scene$`)

    await test.step("MEN-UX-11: Ctrl/Cmd+click opens the Item page in a new tab without a panel", async () => {
      await page.goto(`/campaigns/${table.campaignId}/active-scene`)
      const chip = page.getByRole('link', { name: "Walter Corbitt's diary" })
      await expect(chip).toBeVisible()

      const [tab] = await Promise.all([
        page.context().waitForEvent('page'),
        chip.click({ modifiers: [process.platform === 'darwin' ? 'Meta' : 'Control'] }),
      ])
      // A new tab never inherits the harness's sessionStorage sign-in, so only its URL is asserted here.
      await expect(tab).toHaveURL(itemPage)
      await expect(page).not.toHaveURL(/panel=/)
      await tab.close()
    })

    await test.step('MEN-UX-11: middle-click opens the Item page in a new tab without a panel', async () => {
      const chip = page.getByRole('link', { name: "Walter Corbitt's diary" })
      const [tab] = await Promise.all([page.context().waitForEvent('page'), chip.click({ button: 'middle' })])
      await expect(tab).toHaveURL(itemPage)
      await expect(page).not.toHaveURL(/panel=/)
      await tab.close()
    })
  })

  test('A Rest Handout is grouped by its owner and inserts a chip', async ({ page }) => {
    const table = await prepareMentionTable(page, 'RestHandout')
    const ringId = await postJson(page.request, itemsApiUrl(API_ORIGIN, table.campaignId), table.bearer, {
      name: "Walter's ring",
      playerFacingDescription: table.itemDescription,
      keeperNotes: null,
    })
    await postJson(page.request, itemsApiUrl(API_ORIGIN, table.campaignId, `/${ringId}/handouts`), table.bearer, {
      kind: 'ReadAloud',
      visibility: 'PlayerFacing',
      title: 'Engraving',
      content: textDocument('Tiny letters'),
    })

    await test.step('MEN-UX-10: "@engr" shows "Handouts of Walter\'s ring"', async () => {
      await openNotesEditor(page, table.scenePath)
      await keeperNotesSectionEditor(page).click()
      await page.keyboard.type('@engr')
      const listbox = page.getByRole('listbox', { name: 'Mention suggestions' })
      await expect(listbox).toBeVisible()
      await expect(
        listbox.getByRole('group', { name: "Rest of the Campaign: Handouts of Walter's ring" }).getByRole('option', { name: "Engraving, Handout of Walter's ring" }),
      ).toBeVisible()
    })

    await test.step('MEN-UX-4: Enter inserts the Handout chip with a following space', async () => {
      await page.keyboard.press('Enter')
      await expect(page.getByRole('listbox', { name: 'Mention suggestions' })).toBeHidden()
      await expect(keeperNotesSectionEditor(page).getByText('Engraving', { exact: true })).toBeVisible()
      await expect(keeperNotesSection(page).getByText('All changes saved')).toBeVisible({ timeout: 15000 })
    })
  })

  test('Hovering over a Mention shows its summary', async ({ page, browser }) => {
    const table = await prepareSummaryTable(page, browser, 'HoverSummary')

    await test.step('MEN-UX-16: hovering the diary Mention shows its holder and description', async () => {
      await page.goto(`/campaigns/${table.campaignId}/active-scene`)
      const chip = page.getByRole('link', { name: "Walter Corbitt's diary" })
      await expect(chip).toBeVisible()
      await chip.hover()

      const summary = page.getByTestId('mention-summary')
      await expect(summary).toBeVisible()
      await expect(summary).toContainText("Walter Corbitt's diary")
      await expect(summary).toContainText('Harvey Walters')
      await expect(summary).toContainText('A leather diary')
    })

    await test.step('MEN-UX-17: keyboard focus opens the card at once, and Escape closes it without navigating', async () => {
      const url = page.url()
      const chip = page.getByRole('link', { name: "Walter Corbitt's diary" })
      for (let i = 0; i < 40; i += 1) {
        if (await chip.evaluate((element) => element === document.activeElement)) {
          break
        }
        await page.keyboard.press('Tab')
      }
      await expect(chip).toBeFocused()
      await expect(page.getByTestId('mention-summary')).toBeVisible()

      await page.keyboard.press('Escape')
      await expect(page.getByTestId('mention-summary')).toBeHidden()
      expect(page.url()).toBe(url)
    })
  })

  test('A Handout summary shows its Reveal status', async ({ page, browser }) => {
    const table = await prepareRevealTable(page, browser, 'RevealSummary')

    await test.step('MEN-UX-19: hovering the handout Mention shows "Revealed to 2 of 3 present"', async () => {
      await page.goto(`/campaigns/${table.campaignId}/active-scene`)
      const chip = page.getByRole('link', { name: 'The front door' })
      await expect(chip).toBeVisible()
      await chip.hover()

      await expect(page.getByTestId('mention-summary')).toContainText('Revealed to 2 of 3 present')
    })
  })

  test.describe('touch', () => {
    test.use({ hasTouch: true })

    test('Tapping a Mention shows its summary with a link to its page', async ({ page, browser }) => {
      const table = await prepareSummaryTable(page, browser, 'TapSummary')

      await test.step('MEN-UX-18: a tap opens the Popover without navigating or opening a panel', async () => {
        await page.goto(`/campaigns/${table.campaignId}/active-scene`)
        const chip = page.getByRole('link', { name: "Walter Corbitt's diary" })
        await expect(chip).toBeVisible()
        const url = page.url()
        await chip.tap()

        const open = page.getByRole('link', { name: "Open Walter Corbitt's diary" })
        await expect(open).toBeVisible()
        expect(page.url()).toBe(url)
        await expect(page).not.toHaveURL(/panel=/)
        await expect(page.getByRole('dialog', { name: "Walter Corbitt's diary" })).toHaveCount(0)

        await open.click()
        await expect(page).toHaveURL(new RegExp(`/campaigns/${table.campaignId}/items/${table.itemId}\\?from=active-scene$`))
      })
    })
  })
})
