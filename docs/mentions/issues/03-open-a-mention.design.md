# Design: PBI-MEN-003: A Mention opens its side panel on the Keeper's Active Scene page and its page everywhere else

## Triggers
- 2 (shared data model): the Mention resolution entry has no Scenario id (frontend `KeeperNotesMention`, `frontend/src/scenario-preparation/types/Scene.ts:31-37`; backend `ResolvedKeeperNotesMention`, `KeeperNotesMentionResolver.cs:4`; `KeeperNotesMentionResponse`, `SceneResponses.cs:7`). The page of a Scene-owned Handout needs it (`describeScene` handoutPage, `handoutOwner.ts:75-78`). Deferred to this PBI by [01-mention-this-scenes-material.design.md](01-mention-this-scenes-material.design.md) (Notes for later PBIs) and [mentions ux](../../../specs/mentions/ux.md) section 13.
- 3 (new cross-layer pattern): the first element that opens a side panel on a plain click and a page on a modifier or middle click. Every panel opener today is a button with no href (`material-entry.tsx:104-118`, `investigators-present-section.tsx:132-140`).
- 6 (open questions): the origin `from` on Mention page links; how the chip in `shared` learns that it is on the Active Scene.
- 7 (UX): covered by the existing [mentions ux](../../../specs/mentions/ux.md) section 6, MEN-UX-11, and MEN-A11Y-8. No new options; refinements only (see UX).

## Constraints
- [ADR 0027](../../adr/0027-side-panels-and-origins-are-url-search-params.md) (Decision): panels are host-route search params opened through `useSidePanel` with the history marker; origins are owned by the target route through `originSearchSchema`; params carry ids only; `shared` imports no slice.
- [ADR 0015](../../adr/0015-store-rich-text-as-validated-lexical-json.md): the Mention node shape is unchanged by this PBI.
- [mentions spec](../../../specs/mentions/spec.md): Click; Regression Guardrails (an NPE Mention always points at its profile, never at a Scene link; Keeper-only).
- [mentions ux](../../../specs/mentions/ux.md) section 5 (a Removed chip is never a link or focusable; the editor chip has no hover, focus, or click behavior), section 6, MEN-UX-11, MEN-A11Y-8.
- [navigation ux](../../../specs/navigation/ux.md):
  - section 3: the "Open full page" footer carries `from`; focus returns to the opener; panel openers are buttons (now with the Mention exception, H1); the Scene page host;
  - section 4: the `from` allow-list and the pages that accept it;
  - section 5: a full page is opened with `from` when its origin is on the allow-list.
- `CONTEXT.md` Mention: _Avoid_ "link" as a name for a Mention, so no identifier in this PBI is named `MentionLink*`.
- Existing patterns:
  - typed router link-option unions (`handoutOwner.ts:32-43`);
  - switch-based panel mapping (`panelOf`, `material-entry.tsx:121-132`; `toOpenPanel`, `sidePanelParams.ts:32-47`);
  - per-panel body Strategy (`PANEL_BODIES`, `active-scene-panel.tsx:44-56`);
  - fine-grained context providers (`mention-names-provider.tsx:9-17`).
- Cyclomatic complexity 10 or below (ESLint `complexity`, CA1502).
- No game rules are involved.

## UX
- Selected option: the existing MEN-001 selection ([mentions ux](../../../specs/mentions/ux.md) section 1). `specs/mentions/ux.md` is updated with refinements only:
  - Section 6 gains:
    - **Origin:** on the Active Scene, the href carries `?from=active-scene` when the target page accepts an origin (Human NPC, Mythos Creature, Item, Scene Handout).
    - **Not resolved yet:** a chip the read has not resolved yet is not a link.
    - **No `aria-haspopup`:** the chip's role is link.
    - **Focus return:** closing a panel opened from a chip returns focus to the chip.
  - Section 13: the MEN-003 open decision is closed by D1.
- `specs/navigation/ux.md` section 3 Refinements gains the Mention exception (H1).

## Decisions

### D1: How a Scene-owned Handout Mention gets its Scenario id
| Metric | A: `ownerScenarioId` on the resolution entry | B: `scenarioId` on `mention-targets` handouts, fetched in reading |
| --- | --- | --- |
| Consistency | + extends the entry the read already returns, as the MEN-001 record planned | - reading would depend on an editor-only endpoint (`keeper-notes-section.tsx:323` loads it only in edit mode) |
| Modifiability | + one field, one projection (`EfHandoutDirectory.cs:24-32`) | 0 also one field, plus a new reading-state query |
| Testability | + resolver unit tests plus the existing Scene read integration test | 0 the same, plus a mocked second query in chip tests |
| Simplicity | + no new request | - a second request on every Scene read with Mentions |
| Reversibility | + additive nullable field | + additive |
| Security and correctness | + scoped by the same Campaign join; non-null only when the stored owner matches (`KeeperNotesMentionResolver.cs:70`) | 0 Keeper-only too, but the owner match lives on the client |

- **Chosen:** A, decided on Consistency and Simplicity. Given up: the Scene read grows by one nullable field per Mention.
- **Rejected:** B, which adds a request and makes reading depend on the editor's endpoint. Also rejected: a scenario-less redirect route for Scene Handouts, because it needs a new endpoint and route for one lookup. The Developer must not reintroduce either.

### D2: Whether Mention page links carry `?from=active-scene`
| Metric | A: carry `from` where the page accepts it | B: never carry `from` | C: also add origins to the Investigator and Item Handout pages |
| --- | --- | --- | --- |
| Consistency | + matches navigation ux section 5 and the panel "Open full page" footer (section 3) | - a page left from Run gets only its structural back link, unlike the panel footer | 0 consistent, but widens navigation ux section 4 |
| Modifiability | + one optional search per link | + none | - two more routes, pages, and ux rows |
| Testability | + href assertions per type | + simplest | 0 more tests |
| Simplicity | 0 a per-type flag | + none | - scope creep beyond the PBI |
| Reversibility | + drop the search | + | - route schemas to undo |
| Security and correctness | + `from` is an allow-listed enum, never a URL (`backLinkOrigin.ts:4-16`) | + | + |

- **Chosen:** A, decided on Consistency: the Keeper returns to Run the same way as from a panel. Given up: the Investigator and Item Handout pages keep only their structural back link. Their routes (`campaigns.$campaignId.investigators.$investigatorId.tsx`, `campaigns.$campaignId.items.$itemId.handouts.$handoutId.tsx`) declare no `originSearchSchema`.
- **Rejected:** B, which is inconsistent with the panel footer. C is out of scope and is recorded as a PBI Follow-up. The Developer must not add origins to those two routes in this PBI.

### D3: How the chip (in `shared`) knows its page link and whether a panel opens
| Metric | A: `MentionOpening` context, with the panel mapping injected by Run | B: event delegation in Run |
| --- | --- | --- |
| Consistency | + the same shape as `MentionNamesProvider`; `shared` stays slice-free (ADR 0027) | - parses data attributes off DOM anchors, a pattern used nowhere else |
| Modifiability | + a new host passes a different `panelOf` | - every host repeats the delegation and parsing |
| Testability | + the pure `mentionPageOf` and `mentionPanelOf` plus chip render tests | 0 needs DOM-level click tests on the container |
| Simplicity | 0 one small context and one prop | + less plumbing |
| Reversibility | + local | + local |
| Security and correctness | + typed `OpenPanel`, ids only | - stringly-typed attributes |

- **Chosen:** A, decided on Consistency and Testability. Given up: a little prop plumbing (Run -> KeeperNotesSection -> provider).
- **Rejected:** B. Also rejected: C, where the chip reads the router leaf route id and the Scene query itself, which would put slice knowledge in `shared` (ADR 0027). The Developer must not reintroduce either.

### Single-option decisions
- **"When one fits":** follow spec Click literally. Anything that does not fit opens its page:
  - an Approved Investigator who is not present;
  - an NPE this Scene does not link;
  - an Item this Scene does not link;
  - a Handout of another Scene or of an unlinked Item.
  Membership comes from the Scene read the section already has (`SceneMentionMaterial`, `keeper-notes-section.tsx:23-30`). For a Handout, it is `handouts` plus `itemLinks[].item.handouts`, the same lookup as `locateHandout` (`handout-panel.tsx:79-85`).
- **First link:** the first entry in `nonPlayerEntityLinks` whose `nonPlayerEntity` matches type and id. Its order is "the order linked" (`Scene.ts:41-42`).
- **Panels only on the Active Scene:** panels open only on the Keeper's Active Scene page (Run). The Scene page also hosts `handout` and `entity` panels (navigation ux section 3), but spec Click gives Mentions panels only on the Active Scene, so Mentions on the Scene page navigate to the page.
- **Plain click:**
  - Definition: `button === 0` with no ctrl, meta, shift, or alt.
  - Only that case is intercepted, with `preventDefault` plus `useSidePanel().open(panel, currentTarget)`.
  - Everything else is left to the browser and TanStack `Link`, which skips modified clicks and `defaultPrevented` events.
  - Enter on a focused `a` is a plain click natively. Middle click fires `auxclick` and opens the href natively.
- **Link only when resolved:** the chip is an `a` only when the read has an entry with a non-null name and a page can be built. Removed (null) and not-yet-resolved (no entry) chips stay the existing `span`.
- **No `aria-haspopup`** on the chip. Its accessible name is the shown name (MEN-A11Y-8).
- **Editor chips are never links:** the opening context is provided only inside `ReadingKeeperNotesText` (`keeper-notes-section.tsx:258-278`), never around the editor.

## Patterns
- **Used:** Strategy, as the injected `panelOf` in the `MentionOpening` context. Force: the same chip behaves differently per host page, and hosts live in slices `shared` cannot import.
- **Used:** switch-based mapping, inside `mentionPageOf` (shared) and `mentionPanelOf` (scene-play). Force: a conditional on `targetType`. This is consistent with `panelOf` and `toOpenPanel`. Extract the Handout branch into a helper to stay at complexity 10 or below.
- **Rejected:** a `Record<MentionTargetType, fn>` Strategy table like `PANEL_BODIES`. Five fixed cases with no per-case component gain nothing over a switch.
- **Rejected:** State (a chip has no lifecycle beyond resolved or removed), Chain of Responsibility (there are only two outcomes), Adapter (no foreign interface), and Observer (panel opening already flows through the URL per ADR 0027).

## Invariants
- A Removed or not-yet-resolved chip is a non-focusable `span`, never an `a`.
- A chip in the editor is never a link, focusable, or clickable.
- The href is always the target's page, even when a plain click opens a panel. Only an unmodified primary click opens a panel.
- A panel opens only on the Keeper's Active Scene page, through `useSidePanel().open` (history marker, ADR 0027), with ids only.
- An NPE Mention's page is always the profile, never a Scene link. Only the panel uses a link id: the first matching link.
- `shared` imports no slice. `mentionPanelOf` lives in `scene-play`.
- `ownerScenarioId` is non-null only for a Handout resolved under its stored Scene owner in this Campaign; it is null otherwise. Resolution stays Campaign-scoped and Keeper-only.
- The Mention node's stored shape (ADR 0015) does not change.

## Implementation plan
1. Backend:
   - `IHandoutDirectory.cs` `HandoutIdentity` gains `Guid? ScenarioId`.
   - `EfHandoutDirectory.ListByIdsAsync` projects `scene.ScenarioId` for Scene owners and null for Item owners.
   - `ResolvedKeeperNotesMention` gains `Guid? OwnerScenarioId`. Extract a `ResolveHandout` helper from `Resolve` that returns the title and the Scenario id of the owner-matched Handout.
   - `KeeperNotesMentionResponse` gains `OwnerScenarioId`, mapped in `ScenesController.cs:180`.
   - Update the test fakes in `ScenarioPreparationTestBuilder`.
2. Frontend contract:
   - `keeperNotesMentionSchema` (`sceneApi.ts:58`, `strictObject`) gains `ownerScenarioId: z.string().nullable()`.
   - `KeeperNotesMention` (`Scene.ts`) and `MentionNameEntry` (`mention-names-context.ts`) gain `ownerScenarioId: string | null`.
   - Fix all fixtures.
3. `shared/components/mention-chip/mention-names-context.ts` and `mention-names-provider.tsx`: store the whole entry per key, add `useMentionEntry`, and keep `useMentionName` as derived.
4. New `shared/components/mention-chip/mentionPage.ts`:
   - `MentionPageLink`, a typed union of the six routes in spec Click, in the `handoutOwner.ts` style.
   - `mentionPageOf(campaignId, target, entry, from?)`, which returns null when unresolved, Removed, or a Scene Handout without `ownerScenarioId`. It adds `search: { from }` only for Human NPC, Mythos Creature, Item, and Scene Handout (D2).
   - `isPlainClick(event)`.
5. New `shared/components/mention-chip/mention-opening-context.ts` plus a provider:
   - `MentionOpening = { campaignId; from?: Origin; panelOf?: (target) => OpenPanel | null; openPanel?: (panel, trigger: HTMLElement) => void }`.
   - The default is null, which means no links.
6. `mention-chip.tsx`: split into the presentational chip body (the existing span content) and a chip link that renders TanStack `Link` with the page link plus the plain-click onClick. Add the pointer cursor, the 2px focus ring, and the hover underline. `MentionNode.decorate` also passes `ownerType` and `ownerId`.
7. New `scene-play/services/mentionPanel.ts`: `mentionPanelOf(target, material: SceneMentionMaterial): OpenPanel | null`, per spec Click and the single-option decisions.
8. `keeper-notes-section.tsx`:
   - New optional prop `mentionPanels?: { panelOf; openPanel }` (Mention vocabulary, never `*Link*`).
   - `ReadingKeeperNotesText` wraps the view in the opening provider, with `{ campaignId, from: mentionPanels ? 'active-scene' : undefined, ...mentionPanels }`, only when `mentionMaterial` is set.
9. `run-view.tsx` `KeeperNotesEditor`: call `useSidePanel()` (Run renders inside `SidePanelScopeProvider`, `active-scene-page.tsx:89`) and pass `mentionPanels` built from `mentionPanelOf(target, mentionMaterial)`.
10. Docs (Developer, per the PBI Refinement Protocol):
    - `specs/mentions/spec.md` Resolution adds `ownerScenarioId?`.
    - Click adds "with `?from=active-scene` from the Active Scene where the page accepts an origin".
    - Add a PBI Follow-up: origins for the Investigator and Item Handout pages.
11. E2E and Storybook (below), then the PBI Verification checkboxes.

## Reuse
- Using:
  - `useSidePanel` and `OpenPanel` for panel opening and history;
  - `Origin` and `originSearchSchema` for `from`;
  - the TanStack `Link` modifier handling for new tabs;
  - the `describeHandoutOwner` route shapes as the pattern for `MentionPageLink`;
  - the `SceneMentionMaterial` already passed to the section.
- Not using:
  - `describeHandoutOwner` itself, which lives in scenario-preparation and so cannot be imported into `shared`;
  - `PanelTitleButton`, a button with no href, which cannot open a new tab;
  - the `mention-targets` endpoint in reading (D1).

## TDD units
- Backend:
  - The resolver returns `OwnerScenarioId` for a resolved Scene-owned Handout.
  - It returns null for an Item-owned Handout, a Handout under the wrong owner, a missing Handout, and every non-Handout type.
  - The Scene read integration test includes `ownerScenarioId`, and another Campaign's Handout stays null.
  - `EfHandoutDirectory` projects the Scenario id.
- `mentionPageOf`:
  - Each of the six routes is built.
  - `from` is present only for HumanNpc, MythosCreature, Item, and Scene Handout when given; never for Investigator or Item Handout.
  - It returns null for Removed, unresolved, and a Scene Handout without `ownerScenarioId`.
- `isPlainClick`: true only for button 0 with no modifiers; false for ctrl, meta, shift, alt, and button 1.
- `mentionPanelOf`:
  - Investigator present -> clues; not present -> null.
  - NPE linked once -> entity with that link; linked twice -> the first link in order; unlinked -> null.
  - Human NPC vs Mythos Creature with the same id are not confused.
  - Linked Item -> item; unlinked -> null.
  - Handout of this Scene -> handout; of a linked Item -> handout; of another Scene or an unlinked Item -> null.
- `MentionChip`:
  - Without the opening context it is not a link and not focusable (the existing test stays).
  - Removed is never a link, even with the context (MEN-UX-7, MEN-UX-11).
  - An unresolved chip is not a link.
  - A live chip is a link named by the shown name with the page href (MEN-A11Y-8).
  - A plain click with a fitting panel calls `openPanel` with the panel and the anchor, and prevents navigation.
  - A ctrl, meta, or middle click does not call `openPanel`.
  - Without `panelOf`, a plain click navigates to the page.
  - Enter on the focused chip behaves like a plain click.
- `KeeperNotesSection`:
  - Reading with `mentionPanels` gives chips that open panels.
  - Editing gives no links.
  - Without `mentionPanels` (the Scene page), chips link to pages with no `from`.
- `RunView`: a Mention of a linked Item opens `?panel=item&item=<id>`, and Run stays rendered.
- Storybook:
  - `mention-chip`: Live link (page), Live link on the Active Scene (panel), Removed, Not yet resolved, and a long wrapping link. Add a router decorator if missing.
  - `keeper-notes-section`: "Reading with Mentions on the Active Scene".

## E2E coverage
In `e2e/tests/mentions.spec.ts`, extend the trace header with a PBI-MEN-003 block.
- "Clicking a Mention on the Active Scene opens its side panel" -> new test, covering MEN-UX-11 and MEN-A11Y-8:
  - Seed an Active Scene linking "Walter Corbitt's diary", with Keeper notes mentioning it, through the API.
  - On Run, click `getByRole('link', { name: "Walter Corbitt's diary" })`.
  - Expect the Item panel dialog with that title, the URL containing `panel=item`, and Run's "Keeper notes" heading still present.
  - Close the panel and expect focus back on the chip.
- "Clicking a Mention of unlinked material opens its page" -> new test:
  - The Mythos Creature "Ghoul" is not linked. Click its Mention on Run.
  - Expect the URL `/mythos-creatures/<id>?from=active-scene`, the h1 "Ghoul", and the back link "Back to The Corbitt House".
- PBI Verification "modifier click and middle-click open a new tab" -> new test:
  - Ctrl+click (use `ControlOrMeta`) and then middle-click the linked Item's Mention.
  - For each, expect a new page event whose URL is the Item page, and expect the original page to have no panel (URL without `panel=`).
- "A Mention of a deleted target shows as removed" -> the existing test (link count 0) stays unchanged and still covers MEN-UX-7 and MEN-UX-11 for Removed.
- The Scene page "anywhere else" path is covered by unit tests on `KeeperNotesSection`. The unlinked-material E2E already covers page navigation.

## ADR
- None. The resolution field is additive and reversible. The click behavior is a UX convention, recorded in mentions ux section 6 and the navigation ux exception (H1). The relevant ADR 0027 rules are followed unchanged.

## Phases
- Phase 1: the backend resolution field and its tests. Checkpoint: `feat(men-003): resolve the owning Scenario of a Scene Handout Mention (PBI-MEN-003)`.
- Phase 2: the frontend contract, the chip link, the page and panel mapping, Run wiring, unit tests, and stories. Checkpoint: `feat(men-003): open a Mention's side panel or page (PBI-MEN-003)`.
- Phase 3: spec.md updates, E2E, the Follow-up, and the Verification checkboxes. Checkpoint: `test(men-003): Mention click E2E (PBI-MEN-003)`.

## Human decisions
- **Readiness override:** the backlog lists PBI-MEN-003 as not Ready because the PBI-MEN-001 branch is unmerged even though MEN-001 is done. The human said to proceed. The MEN-001 and MEN-002 code is on master (PR #88).
- **Plan gate, 2026-11-30:** the human replied "approved with defaults", relayed by the Orchestrator and read as approval of every recommendation in this record as written.
- **H1 (approved):** `specs/navigation/ux.md` section 3 Refinements gains: "Exception: a Mention chip is a link to its target's page that opens the side panel on a plain click (mentions ux section 6), so a modifier or middle click still opens the page in a new tab."

## Revisions
