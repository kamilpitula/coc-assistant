# Design: PBI-MEN-004: Keeper-only hover, focus, and tap summaries of a Mention's target

Branch: `feature/men-004-mention-hover-summaries`. Baseline: master (human override; the PBI-MEN-001 branch is unmerged but MEN-001 is `done`).

## Triggers
- **1, new dependency:** `@radix-ui/react-hover-card` and `@radix-ui/react-popover`.
- **2, shared interface:** the Keeper Scene read's `keeperNotesMentions` entry gains `revealedToPresentCount` (D2).
- **3, cross-layer pattern:** the shared chip gets a summary renderer injected by its host (D3). This applies the MEN-003 D3 pattern to a new concern.
- **6, open questions:** composing existing reads or adding a summary read; where Finished-Scene Reveal counts come from.
- **7, UX:** a new component and a changed chip interaction. Option A was selected (see UX).

## Constraints
- **ADRs:**
  - ADR 0027 and the ESLint block at `frontend/eslint.config.js:54-77`: `shared/` imports no slice.
  - ADR 0028 and the ESLint block at `frontend/eslint.config.js:78-94`: `scenario-preparation` imports no `scene-play`.
  - ADR 0033: the client composes cards from per-entity reads.
  - ADR 0009: live updates only invalidate. `sceneReveals` and `scenes` already invalidate `sceneQueryKeys.inCampaign` (`frontend/src/campaign-play/services/liveTopics.ts:29-46`).
  - ADR 0008: a read across bounded contexts goes through a consumer-owned port.
  - ADR 0015: rich text is Lexical JSON.
- **Game rules:** `docs/game-rules/coc7_character_creation_and_development_rules.md`:
  - section 5.2 (Sanity current and maximum);
  - sections 5.3, 5.4, 5.5, and 13 (current and maximum HP and MP; see the gap under Human decisions).
  - The design cites these and does not restate them.
- **Specs:**
  - `specs/mentions/spec.md` Constraints: Keeper-only; a Mention never changes the Scene.
  - `specs/mentions/ux.md` sections 6 and 7, MEN-UX-11, MEN-UX-12, MEN-A11Y-8, and MEN-A11Y-9.
- **CONTEXT.md vocabulary:** Mention (never "tag", "link", or "reference" for it), Reveal, Investigators present, Handout, Item, Non-Player Entity.
- **Existing patterns:**
  - a host-injected Strategy through context (`frontend/src/shared/components/mention-chip/mention-opening-context.ts:7-17`);
  - a lookup table instead of a type switch (`frontend/src/scenario-preparation/types/NonPlayerEntity.ts:20-27`);
  - the dt/dd summary (`frontend/src/campaign-play/components/character-sheet-view/character-sheet-view.tsx:77-97`);
  - `holderStatusOf` and `UNNAMED_INVESTIGATOR` (`frontend/src/scenario-preparation/services/itemHolderStatus.ts:11-13`).
- **Complexity:** cyclomatic complexity of 10 or less. `MentionChip` (`frontend/src/shared/components/mention-chip/mention-chip.tsx:34-67`) already branches, so new behavior goes into a separate component.

## UX
- Selected option: A, a uniform definition list. `specs/mentions/ux.md` is updated: section 7 is rewritten, MEN-UX-16 to MEN-UX-20 and MEN-A11Y-10 to MEN-A11Y-12 are added, and section 13's MEN-004 item is closed. `spec.md` already links ux.md (`specs/mentions/spec.md:66`).
- Not selected:
  - B, a status line and then a stat strip: it amends ux.md, and its facts are unlabelled sentences.
  - C, two sections, "In this Scene" and "About": the tallest card, and the split blurs for the Item holder.
- No prototype.

## Decisions

### D1: Where the summary data comes from

- **Option A: compose the existing Keeper reads on the client** when a card opens. Per type:
  - Investigator: `useKeeperInvestigator` (`frontend/src/campaign-play/hooks/useKeeperInvestigators.ts:14-21`), plus presence from the host Scene's `investigatorsPresent`.
  - Human NPC: `useHumanNpc` (`frontend/src/scenario-preparation/hooks/useNonPlayerEntities.ts:22-30`), plus the link from the host's `nonPlayerEntityLinks`.
  - Mythos Creature: `useMythosCreature` (`useNonPlayerEntities.ts:89-97`), plus the link from the host's `nonPlayerEntityLinks`.
  - Item: `useItem` (`frontend/src/scenario-preparation/hooks/useItems.ts:20-28`), plus the holder's name from `useMentionTargets`.
  - Handout: the `useMentionTargets` handouts (kind, visibility, and owner title; `specs/mentions/spec.md:43`), plus D2's count. No read per chip.
- **Option B: a new Keeper-only summary endpoint,** `GET .../scenes/{sceneId}/mention-summaries`, returning every fact for every Mention.

| Metric | A: compose existing reads | B: summary endpoint |
| --- | --- | --- |
| Consistency | + Composes per-entity reads like ADR 0033 and the side panels (ADR 0028) | - A second shape of facts the pages already show, and a new Campaign Play port for Character Sheet values (ADR 0008) |
| Modifiability | + A new fact changes one fact builder | - Every fact change touches the backend contract, its mapping, and the client schema |
| Testability | + Pure fact builders, and component tests with stubbed queries | 0 Testable, but needs integration tests across three contexts |
| Simplicity | + Frontend only, apart from D2 | - Ports, a service, a controller, DTOs, and a client schema |
| Reversibility | + Easy to replace with an endpoint later | - A public contract that is hard to remove |
| Security and correctness | + Every read is already Keeper-only (404 otherwise) | + Server-side too |
| Performance | 0 At most one read per card on its first open, then cached; queries run only while the card's content is mounted | + One read per Scene, but it fetches facts for chips never hovered |

- **Chosen:** A. Consistency, simplicity, and reversibility decided it. It gives up one extra read the first time each Investigator, NPC, or Item card opens; the Keeper Investigator read returns the whole Character Sheet.
- **Rejected:** B. It duplicates page facts in a contract that crosses bounded contexts, and it needs a new port. The Developer must not add a summary endpoint.

### D2: Handout Reveal count for an Active or Finished host Scene

- **Option A: extend the Keeper Scene read.** Each resolved Handout entry of `keeperNotesMentions` gains `revealedToPresentCount: number | null`.
  - It is computed in `SceneService.ToDetailAsync` (`backend/src/ScenarioPreparation/CocAssistant.ScenarioPreparation.Application/SceneService.cs:233-243`) from the loaded Scene's Reveals and `InvestigatorsPresent`.
  - Both are already loaded (`backend/src/ScenarioPreparation/CocAssistant.ScenarioPreparation.Infrastructure/EfSceneRepository.cs:144-148`; `Scene.cs:44-47`).
  - Reveals are children of the Scene in Scenario Preparation (`backend/src/ScenarioPreparation/CocAssistant.ScenarioPreparation.Domain/Reveal.cs:3-10`), so no other context is involved.
- **Option B: the host injects the count from Scene Play's Keeper Scene History** (`frontend/src/scene-play/services/sceneHistoryApi.ts:10-20`).
  - Run could do this.
  - The Scene page and `KeeperNotesSection` cannot: they are in `scenario-preparation`, which must not import `scene-play` (ADR 0028).
- **Option C: the ActiveScene read for an Active Scene, and Scene History for a Finished one.** It has B's ADR 0028 problem, plus two code paths.

| Metric | A: Scene read field | B: Scene History, injected | C: ActiveScene + History |
| --- | --- | --- | --- |
| Consistency | + The same context and the same read that already resolves Mentions | - Breaks ADR 0028 on the Scene page, or puts logic in a route file | - As B, with two sources |
| Modifiability | + One field beside the Mention entry | 0 Coupled to the History shape | - Two shapes |
| Testability | + A pure count, with integration tests in the existing `SceneMentionApiTests` | 0 Client-only | - Two paths to cover |
| Simplicity | + One small helper, one DTO field, one zod field | - An adapter per host | - The most code |
| Reversibility | 0 An additive contract field; removing it is a contract change | + Client-only | + Client-only |
| Security and correctness | + The server applies eligibility and present-only counting in one place, on a Keeper-only read | 0 Correct, but a Campaign-wide read for one number | 0 As B |
| Performance | + No extra query | - Downloads the whole History, including Roll Requests | - Two reads |

- **Chosen:** A. Consistency with ADR 0028, simplicity, and correctness decided it. It gives up a frontend-only PBI: there is a small backend change and a contract amendment.
- **Rejected:** B and C. They need `scene-play` data inside `scenario-preparation`. The Developer must not use Scene History or the ActiveScene read for the summary.
- **Rule:** `revealedToPresentCount` is non-null only when all of these hold:
  - the target is a Handout resolved under its stored owner;
  - the owner is this Scene or an Item this Scene links;
  - the Handout is Player-facing;
  - the Scene is Active or Finished.

  Otherwise it is null. The value is the number of distinct Investigators present who are recipients of any Reveal in this Scene whose subject is this Handout. Visibility comes from the Scene's Handouts and the linked Items' Handouts that `ToDetailAsync` already loads; add no query.

### D3: How the shared chip gets its summary

- **Option A: a new fine-grained `MentionSummaryContext`.**
  - Files: `frontend/src/shared/components/mention-chip/mention-summary-context.ts` and `mention-summary-provider.tsx`.
  - Its value is `{ render: (target: MentionTarget) => ReactNode }` or null.
  - `ReadingKeeperNotesText` in `KeeperNotesSection` (`frontend/src/scenario-preparation/components/keeper-notes-section/keeper-notes-section.tsx:280-316`) provides it, using the Scene material it already has.
- **Option B: add `renderSummary` to the existing `MentionOpening`.**

| Metric | A: separate context | B: extend MentionOpening |
| --- | --- | --- |
| Consistency | + Follows the frontend rule of fine-grained providers and the MEN-003 D3 shape | 0 The same mechanism, with concerns mixed |
| Modifiability | + Opening (panels) and the summary change independently | - Both hosts' opening objects change for a summary concern |
| Testability | + The chip is tested with and without a summary | 0 Same |
| Simplicity | 0 One more small context | + No new file |
| Reversibility | + Easy | + Easy |
| Security and correctness | N/A Client presentation only | N/A Same |

- **Chosen:** A. Modifiability, and consistency with the provider rule in the frontend CLAUDE.md, decided it. It costs two small files.
- **Rejected:** B. It mixes the click Strategy with presentation.
- The context holds a render function, not a component type, because a component type built in `useMemo` remounts whenever the material changes.
- Without a provider, a chip has no card.

### D4: Touch detection and tap interception

- **Option A: by interaction modality.**
  - Record `pointerType` on `onPointerDown` in a ref.
  - In the link's `onClick`, a plain click whose recorded pointer is `touch` calls `preventDefault`, opens the Popover, and returns before the MEN-003 panel path (`frontend/src/shared/components/mention-chip/mention-chip.tsx:46-56`).
- **Option B: by device capability.** A `(hover: none)` media query switches the chip to a Popover trigger.

| Metric | A: pointerType | B: media query |
| --- | --- | --- |
| Consistency | + Extends the existing `isPlainClick` gate | 0 No media-query behavior exists on chips |
| Modifiability | + Contained in the chip | 0 Same |
| Testability | + `pointerDown` with `pointerType: 'touch'` and then a click in unit tests; Playwright `tap()` with `hasTouch` | - Needs `matchMedia` stubs and a mobile Playwright project |
| Simplicity | + One ref and one branch | 0 Similar |
| Reversibility | + Easy | + Easy |
| Security and correctness | + Right on hybrid devices | - Wrong on hybrid devices: a touch laptop's mouse gets the Popover, or a tablet's tap navigates |

- **Chosen:** A, because it is correct on hybrid devices and easy to test.
- **Rejected:** B. The Developer must not branch on `matchMedia` or `(hover: none)`.

### Single-option decisions
- **Wrapper placement:** `frontend/src/shared/components/ui/hover-card.tsx` and `ui/popover.tsx`, in shadcn style like the other `ui/*` primitives (ux.md section 9). Install the latest 1.x of both packages with npm, matching the `@radix-ui/*` family in `frontend/package.json:27-34`.
- **Focus opens at once:**
  - The HoverCard is controlled: `openDelay` 300 and `closeDelay` 200 for the pointer.
  - The chip's `onFocus` opens it at once only when a tested `isKeyboardFocus` helper finds `element.matches(':focus-visible')`.
  - The chip's `onBlur` closes it at once.
  - Escape relies on the Radix dismissable layer; a unit test confirms this with focus on the trigger.
  - Reason: Radix's own trigger focus handling waits for the open delay, which ux.md 7.2 forbids, and without the guard a mouse click or a tap would open the card.
- **Description excerpt:**
  - A new pure `richTextPlainText(document)` in `frontend/src/shared/services/richText.ts` joins text nodes, with a newline between blocks and at Lexical linebreaks. The card clamps it with `line-clamp-3`.
  - String descriptions (Human NPC, Mythos Creature) are used as they are.
  - Reason: `RichTextView` in the card would make links focusable, and its blocks do not clamp cleanly.
- **Summary bodies:**
  - They live in one `frontend/src/scenario-preparation/components/mention-summary/` component, because their only host, `KeeperNotesSection`, is in that slice. It may import `campaign-play` hooks, as the slice already does (for example `create-item-page.tsx:3`).
  - The Investigator fact builder lives in `frontend/src/campaign-play/services/`, its subject's slice. ADR 0028 governs panel bodies, not summaries; this follows its spirit.
- **"Played" fact:** extract `hasBeenPlayed(item)` (some Scene not Prepared) from `itemInPlayReason` (`frontend/src/scenario-preparation/services/itemInPlay.ts:8-13`) and use it in both places.
- **Holder name:**
  - It comes from the `useMentionTargets` Investigators.
  - A missing name is `UNNAMED_INVESTIGATOR`, as in `holderStatusOf`.
  - The "Held by" value is that name, or "No one".
- **Hidden description:**
  - A pure `summaryDescription(facts)` builds "{label}: {value}." for each fact, with "not set" for a missing value.
  - While the card is open, the facts render both in the card and in a sr-only span beside the link, outside it.
- **Live updates:** no new topic. The existing invalidations refresh the Scene read (counts and presence), Items, and Investigators (`liveTopics.ts:21,29-46`).

## Patterns
- **Used: Strategy as a lookup table** in `mention-summary.tsx`. A `Record<MentionTargetType, SummaryBody>` picks the body for each type. Force: a five-way type conditional that would push the component over complexity 10. It mirrors `NON_PLAYER_ENTITY_PROFILE_PATHS`.
- **Used: host-injected Strategy** through `MentionSummaryContext` (D3). Force: shared code must not know slice data (ADR 0027). It is the same pattern as MEN-003 D3.
- **Used: Observer, as it already exists:** SignalR invalidation topics (ADR 0009). Nothing new.
- **Rejected: State** for the chip's open modes. Two booleans with Radix-managed transitions are simpler, and there is no lifecycle force.
- **Rejected: Facade** (a `useMentionSummary` hook combining every query). It would call the hooks of every type, or need conditional hooks.
- **Rejected: Adapter or Decorator** around `Link`. Radix `asChild` composition is enough.
- **Rejected: Template Method** for the bodies. They share only the frame, which is a presentational component (`MentionSummaryFacts`).

## Invariants
- **Keeper-only:**
  - Summaries render only where `MentionSummaryContext` is provided, which is Keeper reading only.
  - Every read they use is Keeper-only.
  - A summary writes nothing and never adds a Reveal or a Scene link.
- **No card, no fetch:** Removed, unresolved, page-less, and editor chips never mount a card or start a query.
- **MEN-003 is unchanged for mouse and keyboard:**
  - a plain click or Enter opens the panel or the page;
  - a modifier click or a middle-click goes to the href;
  - the link's accessible name is the shown name, with no `aria-haspopup`.
- **Touch:** a tap never navigates or opens a side panel by itself.
- **Hover card content:** nothing inside it is focusable.
- **The Reveal count:**
  - counts only Investigators present;
  - counts only Reveals in the host Scene;
  - is non-null only under the D2 rule;
  - is computed only on the server.
- **Imports:** `shared/` imports no slice, and `scenario-preparation` imports no `scene-play`. No new ESLint baseline entries.
- **Wording:** the UI never says "in play", and never calls a Mention a "tag", a "link", or a "reference".

## Implementation plan
1. **Backend.**
   - Add a pure static `HandoutRevealCounts` in `CocAssistant.ScenarioPreparation.Application`, beside `KeeperNotesMentionResolver.cs`. It applies the D2 rule.
   - `ResolvedKeeperNotesMention` gains `int? RevealedToPresentCount`; apply it in `SceneService.ToDetailAsync`.
   - Map it in `KeeperNotesMentionResponse` (`SceneResponses.cs:7`) and in `ScenesController.ToMentionResponse` (`ScenesController.cs:179-180`).
2. **`specs/mentions/spec.md`** (the PBI's Refinement Protocol).
   - Resolution adds `revealedToPresentCount` and the D2 rule.
   - The Hover summary's Item line says "whether it is part of a Scene that has been played".
   - The Handout line names the host Scene and the eligibility rule.
3. **Frontend contract.** Add `revealedToPresentCount: number | null` to `KeeperNotesMention` (`frontend/src/scenario-preparation/types/Scene.ts:31-39`) and to the Scene zod schema in `sceneApi.ts`.
4. **Primitives.** Run `npm install @radix-ui/react-hover-card @radix-ui/react-popover`, then add `ui/hover-card.tsx` and `ui/popover.tsx`.
5. **Shared helpers.**
   - `richTextPlainText` in `shared/services/richText.ts`.
   - In `shared/components/mention-chip/`:
     - `mention-summary-context.ts` and `mention-summary-provider.tsx`;
     - `mention-summary-facts.tsx`: the header, the `dl`, the skeleton, the failure copy, and the clamped description;
     - `mentionSummaryText.ts` (`summaryDescription`);
     - `isKeyboardFocus`.
6. **Live chip.** Extract the live branch of `MentionChip` into `live-mention-chip.tsx` in the same folder. It adds:
   - the HoverCard trigger and the Popover anchor around the existing `Link`;
   - the D4 tap interception;
   - opening on focus and closing on blur;
   - the sr-only description with `aria-describedby`;
   - the Popover's "Open {name}" `Link`, built from the same `page`.

   `MentionChip` keeps its early returns.
7. **Fact builders.**
   - `frontend/src/campaign-play/services/investigatorSummaryFacts.ts`.
   - `frontend/src/scenario-preparation/services/mentionSummaryFacts.ts`, for Human NPC, Mythos Creature, Item, and Handout.
   - `hasBeenPlayed` in `itemInPlay.ts`.
8. **`frontend/src/scenario-preparation/components/mention-summary/mention-summary.tsx`:** the lookup Strategy and the body for each type.
9. **Host.** `ReadingKeeperNotesText` in `keeper-notes-section.tsx` wraps the view in `MentionSummaryProvider` only when `mentionMaterial` is given. Run and the Scene page do not change.
10. **Storybook and unit tests.** Stories per ux.md 7.7, and the unit tests below.
11. **E2E** (below).
12. **PBI follow-up.** In `docs/mentions/issues/04-mention-hover-summaries.md` `## Follow-ups`, add: "Track current and maximum Hit Points and Magic Points on the Character Sheet (game rules sections 5.3, 5.4, 13); hover summaries show the single value until then."

## Reuse
- **Using:**
  - hooks: `useKeeperInvestigator`, `useHumanNpc`, `useMythosCreature`, `useItem`, `useMentionTargets`;
  - labels: `HANDOUT_KIND_LABELS` and `HANDOUT_VISIBILITY_LABELS` (`frontend/src/scenario-preparation/types/Handout.ts:15-38`), `UNNAMED_INVESTIGATOR`;
  - `mentionPageOf` and `isPlainClick` (`frontend/src/shared/components/mention-chip/mentionPage.ts:42-102`);
  - `Skeleton`;
  - the chip's `TYPE_ICONS` (`mention-chip.tsx:11-17`), shared with the card header.
- **Not using:**
  - `RichTextView` in the card (it has focusable links);
  - `toRevealStatus` (`frontend/src/scene-play/services/subTabGrouping.ts:135`): different wording, and it lives in `scene-play`;
  - `useSceneHistory` and `useActiveScene` (D2);
  - `Badge` (ux.md section 9);
  - the "Held by" sentence from `holderStatusOf` (the `dl` splits the label from the value).

## TDD units

### Backend
- **`HandoutRevealCounts`:**
  - An Active Scene with 3 present and a Handout revealed to 2 gives 2.
  - A recipient no longer present is not counted.
  - Two Reveals to the same Investigator count once.
  - A Player-facing Handout of a linked Item is counted.
  - A Finished Scene counts against its present list as it finished.
  - Null for: a Keeper-facing Handout; a Handout of another Scene or of an unlinked Item; a Prepared Scene; an unresolved Handout; a non-Handout target.
- **`SceneMentionApiTests` (integration):**
  - `Given_an_Active_Scene_with_a_Handout_revealed_to_two_of_three_present_When_the_Keeper_reads_the_Scene_Then_the_Handout_Mention_has_revealedToPresentCount_2`.
  - A Prepared Scene gives null.
  - A Player still gets 404.

### Pure frontend helpers
- **`richTextPlainText`:**
  - paragraphs and a linebreak;
  - nested lists;
  - a link keeps its text and drops its URL;
  - empty and null documents.
- **`summaryDescription`:**
  - "{label}: {value}." for each fact;
  - "not set" for null;
  - no facts.
- **`investigatorSummaryFacts`:**
  - the row order;
  - "Unknown Player";
  - the custom Occupation fallback;
  - SAN "55 of 99";
  - the single values for HP, MP, and Luck;
  - nulls;
  - "Present" and "Not present";
  - no presence row while Prepared.
- **`mentionSummaryFacts`:**
  - a Human NPC with and without a link (the first link's Player-facing name);
  - the Mythos Creature's kind and description;
  - Item:
    - "No one", the holder's name, and the `UNNAMED_INVESTIGATOR` fallback;
    - "Part of a Scene that has been played" and "Not yet";
    - no Description row when the description is empty.
  - Handout:
    - "This Scene", another Scene's title, and an Item's name;
    - a Reveals row only for a non-null count, including "Revealed to 0 of 3 present".
- **`hasBeenPlayed`:** with the existing `itemInPlayReason` tests still green.
- **`isKeyboardFocus`:** true for `:focus-visible`, false otherwise, with `matches` stubbed.

### Components
- **`LiveMentionChip`** (MEN-UX-17, MEN-UX-18, MEN-A11Y-10, MEN-A11Y-11):
  - Opening:
    - hover opens after 300ms (fake timers);
    - keyboard focus opens at once;
    - focus from a mouse-down does not open at once.
  - Closing:
    - Escape closes without navigating and without calling `openPanel`;
    - blur closes.
  - Clicks:
    - Enter and a plain click still call `openPanel`;
    - a modifier click is left alone.
  - Touch:
    - a touch pointer-down and then a click calls `preventDefault`;
    - it opens the Popover with "Open {name}", whose href is the page;
    - it does not call `openPanel`.
  - The Popover closes on Escape, and focus returns to the chip.
  - Screen readers:
    - `aria-describedby` points at a sr-only element outside the link;
    - the link's accessible name is unchanged.
  - No card:
    - without a provider;
    - for Removed, unresolved, and editor chips, which also never call `render`.
  - Nothing focusable inside the hover card.
- **`MentionSummaryFacts`:**
  - the loading skeleton;
  - the failure copy;
  - dt/dd pairs;
  - the em dash with "not set";
  - `line-clamp-3` on the description.
- **`MentionSummary`, with stubbed queries** (MEN-UX-16):
  - each type;
  - a query error or a null (404) shows "Couldn't load this summary.";
  - a Handout makes no read for its chip.
- **`KeeperNotesSection`:**
  - the reading state provides the summary only with `mentionMaterial`;
  - the editor shows no cards.

## E2E coverage
In `e2e/tests/mentions.spec.ts`:
- **Spec scenario "Hovering over a Mention shows its summary"** (MEN-UX-12, MEN-UX-16, MEN-UX-17) becomes the new test `'Hovering over a Mention shows its summary'`.
  - Setup:
    - the Item "Walter Corbitt's diary" has a Player-facing description;
    - it is given to "Harvey Walters" on an Active Scene (reuse or extract the give helper from `e2e/tests/items-in-play.spec.ts` into `e2e/fixtures/scene-play`);
    - the Keeper notes mention it.
  - Hovering shows `getByTestId('mention-summary')` with:
    - the name;
    - "Held by" "Harvey Walters";
    - the start of the description.
  - Tab focus shows the card at once.
  - Escape hides it, and the URL is unchanged.
- **Spec scenario "A Handout summary shows its Reveal status"** (MEN-UX-19) becomes the new test of the same title.
  - "The Corbitt House" is Active with three present.
  - The Player-facing Handout "Diary page" is revealed to two of them through the API.
  - Hovering its Mention on Run shows "Revealed to 2 of 3 present".
- **MEN-UX-18** becomes the new test `'Tapping a Mention shows its summary with a link to its page'`, in a `describe` with `test.use({ hasTouch: true })`.
  - `tap()` shows the Popover and "Open {name}". The URL is unchanged, and no side panel opens.
  - Tapping the link opens the target's page.
- **Checked against the existing tests:**
  - The MEN-UX-11 click and modifier tests (`e2e/tests/mentions.spec.ts:665-728`) are unchanged: the focus-visible guard keeps a click from opening the card at once.
  - The MEN-UX-7 Removed test (`:410`) gains an assertion that hovering shows no `mention-summary`.

## ADR
- None, for three reasons:
  - The Radix packages extend the existing shadcn/Radix family (`frontend/package.json:27-34`), and no earlier Radix addition has an ADR.
  - `revealedToPresentCount` is an additive field on an existing Keeper read, inside one bounded context, documented in the mentions spec.
  - The injected summary repeats the MEN-003 D3 pattern.

## Phases
1. **Phase 1:** the backend count, the contract, the spec amendment, and unit and integration tests. Checkpoint: `feat(men-004): Reveal count on Handout Mentions in the Scene read (PBI-MEN-004)`.
2. **Phase 2:** the Radix packages and the `ui/hover-card` and `ui/popover` wrappers. Checkpoint: `feat(men-004): add HoverCard and Popover primitives (PBI-MEN-004)`.
3. **Phase 3:** the shared helpers, the summary context, `LiveMentionChip`, the fact builders, `MentionSummary`, the host wiring, unit tests, and stories. Checkpoint: `feat(men-004): Mention hover and tap summaries (PBI-MEN-004)`.
4. **Phase 4:** the E2E tests and the PBI follow-up entry. Checkpoint: `test(men-004): Mention summary E2E (PBI-MEN-004)`.

## Human decisions
- **2026-11-30, UX gate:**
  - Option "A: uniform list" is selected.
  - The Reveal status covers the host Scene: the Scene whose Keeper notes contain the Mention. It shows only while that Scene is Active or Finished, and counts the Investigators present in it.
  - "No prototype".
  - "Accept all" for the flagged defaults:
    - The Item card says "part of a Scene that has been played" instead of "in play", and the spec is amended.
    - The Investigator presence row is hidden while the Scene is Prepared.
    - HP and MP show the sheet's single value. Tracking current and maximum HP and MP becomes a backlog follow-up.
  - The orchestrator confirmed that this gap is in the app's `DerivedValues` (`frontend/src/campaign-play/types/CharacterSheet.ts:166-168`), not in the game rules (sections 5.3, 5.4, and 13).
- **2026-11-30, plan gate:** "Approve as is". This covers:
  - D2's backend field `revealedToPresentCount` on the Keeper Scene read;
  - the spec amendment;
  - limiting the Reveals row to Handouts of this Scene or of an Item this Scene links.

## Revisions
