# Design: PBI-SPL-010: Edit Keeper notes on Run with autosave, flush before Finish, live refresh

## Triggers
- 2 Shared interface: the shared `KeeperNotesSection` (scenario-preparation) gains a `collapsible` mode, a `saveNow()` handle method, and an `onLeave` callback; `useKeeperNotesAutosave` gains the same.
- 6 Explorer open questions (a)-(e); most are answered by the specs (see "Open questions resolved"). D2 and D3 are real choices.
- 7 UX: Run's Keeper notes become editable. Covered by the existing ux.md (scene-play section 25, scenario-preparation section 73); no new UX options.
- 5 checked: scene-play imports scenario-preparation, which ADR 0028 allows (it forbids only the reverse); no reverse import is added.

## Constraints
- specs/scene-play/ux.md 25.1-25.6 (SPL-UX-78..83, SPL-A11Y-30..32) and 25.7 (Option A, finish rule (i)); 21.3 (Run grid; the region keeps its Hide/Show trigger).
- specs/scenario-preparation/ux.md 73.1-73.8 (SP-UX-110..115, SP-A11Y-61..66).
- specs/scene-play/spec.md: scenarios "The Keeper adds to the Keeper notes during play", "Keeper notes edited in another tab conflict on Run", "Keeper notes reach the Keeper's other tabs live"; Definition of Done items for Run notes; "Keeper notes, and any live signal about them, never reach a Player."
- ADR 0028 (scenario-preparation never imports scene-play); ADR 0036 (`scenes` is a Keeper-only live topic); ADR 0037 (notesVersion; a notes save never blocks a finish).
- PBI-SPL-009 design record D3 (reducer + hook, `retry: false`; no mutation retry, paused networkMode, or scope) and its client invariants - background, binding only where ADR 0037 is.
- CONTEXT.md terms: Keeper notes, Scene, Active Scene, Finished Scene, Keeper. "Run" is a UI sub-tab label, not a CONTEXT.md term (H4).
- Game rules: none apply.
- Cyclomatic complexity <= 10; no new suppressions in frontend/eslint.config.js.
- frontend/CLAUDE.md: a context provider once prop drilling would exceed 2 levels; fine-grained, single-purpose providers.
- Existing patterns: `HeadingOffsetProvider` (shared/providers/heading-offset, e.g. clues-panel.tsx:55); `page.route` failure injection in E2E (campaign-list.spec.ts:277); two-tab live test with Player hub frames (e2e/tests/scene-live-updates.spec.ts:16); finish refetch not awaited so the page message is set first (useActiveScene.ts:57-61, active-scene-header.tsx:82-96).

## Backend check (no change)
- PUT keeper-notes is in the authorization matrix (ScenarioPreparationAuthorizationMatrixTests.cs:204); Player and foreign callers get 404 (SceneKeeperNotesApiTests.cs:170-182).
- The `scenes` topic refreshes Run's Scene read: its `inCampaign` prefix covers `detail` (liveTopics.ts:42-46, sceneApi.ts:83-87).

## UX
- Selected option: Option A (already chosen, scene-play ux 25.7) - `specs/scene-play/ux.md` existing, with the clarifying edits H1-H3 committed with this record.

## Open questions resolved from the specs
- (a) The 5 s finish wait: scene-play ux 25.2 says the button reads "Finishing..." throughout (flush plus finish); no other visible state. The wait is silent.
- (b) Refused and too-long content is not resent on unmount (useKeeperNotesAutosave.ts:185-195), matching 73.2 "Refused ... No retry; the next change saves again". Dropped, not forced. It still counts as unsaved for the leave prompt (useKeeperNotesAutosave.ts:38-48) and for the 25.2 Alert.
- (c) Done stays `aria-disabled` while it waits (73.2). A second press joins the same wait (useKeeperNotesAutosave.ts:77-86).
- (d) Link text "Open {title} in Scenario" (25.2); target `/campaigns/$campaignId/scenarios/$scenarioId/scenes/$sceneId` (as item-scenes-section.tsx:32).
- (e) Empty text "No Keeper notes yet.": 21.3 makes the region the section 25 `keeper-notes-section`, section 25 defers copy to 73, and 73.1 says "No Keeper notes yet.", as every other notes view in the app does. Section 12's "No Keeper notes." is superseded (H3).

## Decisions

### D1: How Run gets Hide/Show around the shared section
| Metric | Option A: `collapsible` prop on the shared `KeeperNotesSection` | Option B: scene-play wrapper owns a Radix `Collapsible`; shared section takes header-action and content-wrapper slots |
| --- | --- | --- |
| Consistency | + One component for both places, as 73 intro and 73.6 say | - Splits one section's behavior across two slices |
| Modifiability | + Hide/Show rules sit beside the Edit/Done state they depend on (trigger hidden while editing, Edit expands) | - The wrapper must know the editing state to hide the trigger; 3+ props cross the boundary |
| Testability | + One component test file covers SPL-UX-83 | 0 Testable, but needs both components mounted |
| Simplicity | + One boolean, one small reading subcomponent | - Slot props and render callbacks |
| Reversibility | + Remove the prop | 0 Similar |
| Security and correctness | + Open state lives in the parent `KeeperNotesSection`, so it survives editing; Edit sets it open | 0 Same if wired correctly |

- **Chosen:** A, because of Consistency, Modifiability, and Simplicity - giving up a shared section that knows one Run-only presentation flag.
- **Rejected:** B. The Developer must not keep or rebuild a scene-play notes wrapper; `frontend/src/scene-play/components/keeper-notes-section/` is deleted (replaced, as the PBI-SPL-009 record said).

### D2: How Finish (header) flushes the notes editor (Run, in the Outlet) and how the unsaved-notes Alert reaches the no-Active-Scene view
Props would cross 4+ levels: ActiveScenePage -> ActiveSceneBody -> KeeperSubTabs -> ActiveSceneHeader -> FinishControl (active-scene-page.tsx:95, 258, 301; active-scene-header.tsx:38). The header sits outside the existing tab context provider (active-scene-page.tsx:301-303).

| Metric | Option A: new single-purpose `KeeperNotesFlushProvider` in scene-play, owned by `ActiveScenePage` | Option B: extend `ActiveSceneTabContext` and drill props to the header | Option C: watch the notes mutation in the TanStack mutation cache (`useIsMutating` + mutationKey) |
| --- | --- | --- | --- |
| Consistency | + Matches the frontend/CLAUDE.md provider rule (more than 2 levels, fine-grained) | - Widens an already broad context that unmounts with the Keeper sub-tabs, so it cannot hold the Alert state | - A new way of observing saves |
| Modifiability | + Other Run editors (PBI-BEAT-002) can register without touching the header | - Every new piece of state threads through two channels | 0 |
| Testability | + Provider and hook unit-testable with a fake handle | 0 | - Needs mutation-cache internals |
| Simplicity | 0 One provider, one hook, one tiny pure timeout helper | - Props through 4 layers plus a context field | + Least code |
| Reversibility | + Local to scene-play | + | + |
| Security and correctness | + Can send a waiting change at once (25.2) | + Same | - Cannot send a debounced change that is not yet a mutation; breaks "sent at once" |

- **Chosen:** A, because of Correctness and Consistency with the provider rule - giving up one more provider in the tree.
- **Rejected:** B (widens the tab context, cannot hold the Alert state after unmount) and C (cannot flush a pending debounce). The Developer must not reintroduce either.
- Provider shape (names are the Developer's, within CONTEXT.md vocabulary):
  - `register({ title, scenarioId, sceneId, saveNow })` from Run's `KeeperNotesRegion`; returns an unregister function.
  - `flushBeforeFinish(): Promise<boolean>`: true when nothing is registered or `saveNow()` confirms within 5000 ms, otherwise false.
  - `reportLeave(scene, saved: Promise<boolean>)`.
  - `unsavedNotes: { title, scenarioId, sceneId } | null`, with `markUnsaved(scene)` and `clear()`.

### D3: The Scene is finished from another window while editing (scene-play ux 25.2, last bullet)
| Metric | Option A: Run unmounts at once; the hook's unmount save reports its outcome to the provider; an unconfirmed save shows the Alert on the no-Active-Scene view | Option B: hold the old Keeper view (up to 5 s) while flushing, then switch |
| --- | --- | --- |
| Consistency | + Reuses the unmount flush 25.3 already requires | - No view-hold pattern; the page renders straight from `active.data` (active-scene-page.tsx:249-251) |
| Modifiability | + The same path covers Finish refused as already finished (`onAlreadyFinished`) | - Every Keeper-view consumer must tolerate a stale Scene |
| Testability | + One promise per leave, easy to fake | - Timing-heavy page tests |
| Simplicity | + About one callback | - A "displayed scene" separate from server state |
| Reversibility | + | 0 |
| Security and correctness | + The save is sent in the same commit as the view change | - Shows Finish, Reveal, and other controls on an already Finished Scene for up to 5 s |

- **Chosen:** A, because of Correctness and Simplicity - giving up the old wording "before Run changes to the no-Active-Scene view": the view changes at once and the Alert may appear up to one request later. ux.md 25.2 reworded accordingly (H1).
- **Rejected:** B - live controls on a Finished Scene. The Developer must not delay the view change.
- The page acts on a leave report only if the Active Scene is gone when it resolves (`queryClient.getQueryData(activeSceneQueryKeys.detail(campaignId)) === null`). A sub-tab switch (25.3) never shows the Alert.

### Single-option decisions
- `saveNow()` on `KeeperNotesSectionHandle` and the hook: sends a waiting, retrying, or failed change at once (or joins the save in flight); resolves true once the latest editor content is confirmed (at once when idle or saved); resolves false at once on the first unconfirmed outcome (retrying, failed, offline, conflict, refused, gone, too long). It never leaves editing and never sets the Done offline hint. Reason: 25.2 keeps the editor open with its state and text when a finish fails or is refused, so the existing `finishEditing` (which calls `onDone`) cannot serve the finish. `finishEditing` becomes: offline -> hint and false; otherwise `saveNow()` then `onDone` on true (DRY).
- Defect found by reading the code (the Developer confirms it with a failing test first): a change typed while a save is in flight is lost on Done and on unmount. `finishSave` resolves Done on any success even when `resave` is set (useKeeperNotesAutosave.ts:90-98; keeperNotesSave.ts:61-65, 96-97), and the unmount flush skips `saving` as not sendable (useKeeperNotesAutosave.ts:50-52, 186-205). Fix: Done and `saveNow` confirm only after the resave is confirmed; the unmount flush chains on the in-flight save (its promise kept in a ref) and then sends the latest content with the confirmed version, dropping it on 409, 400, or 404. This restores 73.2 "changes made during it are saved when it returns" and the 25.3 unmount save; it also fixes Done on the Scene page.
- `onLeave?: (saved: Promise<boolean>) => void` (hook argument and section prop): called from the unmount cleanup only when something was unsaved, with the unmount save's outcome, or `Promise.resolve(false)` for content that cannot be sent (offline, conflict, refused, too long).
- Run heading levels: Run wraps the section in `HeadingOffsetProvider value={1}`, keeping today's `headingOffset={1}` (scene-play keeper-notes-section.tsx:37) without changing the Scene page.
- Collapsible reading layout: h2, then a wrapping group of "Hide Keeper notes"/"Show Keeper notes" (`aria-expanded`) followed by "Edit". The region starts open (21.3); Edit is shown while collapsed and opens the region; no trigger while editing.
- Finish wait: `FinishControl` shows `pending = flushing || finish.isPending` ("Finishing...", finish-scene-dialog.tsx:51), runs `await settleWithin(flushBeforeFinish(), FINISH_NOTES_WAIT_MS)` then `finish.mutate`, and on success calls `onFinished(title, { notesSaved })`. The page calls `markUnsaved(scene)` in the same handler that sets "{title} finished.". `FINISH_NOTES_WAIT_MS = 5000` and a pure `settleWithin(promise, ms)` live in a scene-play service.
- Alert: `Alert variant="warning" role="alert"` "Your latest Keeper notes weren't saved." with a `Link` "Open {title} in Scenario", rendered by `NoActiveScene` directly after its `h1` through an optional prop (H2). Cleared when a new Active Scene appears or on the next finish.
- Player view unchanged; no new topic, endpoint, or backend change.

## Patterns
- **Used (existing):** State, the transition table in keeperNotesSave.ts - rows are added only if the resave fix needs them; no new status.
- **Used (existing):** Observer through the `scenes` topic - no new observer.
- **Used:** a mediator-style provider (`KeeperNotesFlushProvider`) - force: two components in separate subtrees (header `FinishControl`, Run's notes region) must coordinate one ordering (flush, then finish) without knowing each other.
- **Rejected:** Decorator or Proxy around `useFinishActiveScene` to hide the flush - it puts a UI wait into a data hook, and the dialog's "Finishing..." must cover the wait.
- **Rejected:** Command or a save queue - one save in flight plus "latest content wins" needs a flag and one promise ref (as in PBI-SPL-009).
- **Rejected:** Strategy or Template Method for Run vs the Scene page - one boolean prop and a reading subcomponent keep complexity under 10.

## Invariants
- An editor's content is never replaced by a live update while editing (keeper-notes-section.tsx:189; hook init useKeeperNotesAutosave.ts:62). The reading state refreshes silently: no announcement, no focus move.
- A notes save never blocks or fails a finish; the finish is sent at most 5 s after "Finish Scene", whatever the notes outcome.
- A failed or refused finish leaves the editor open with its text and state.
- `saveNow`, Done, and the unmount save confirm only the latest editor content. 400, 404, and 409 are never retried; no mutation `retry`, `networkMode`, or `scope`.
- The unsaved-notes Alert appears only after the Scene stopped being Active, never after a sub-tab switch.
- scenario-preparation imports nothing from scene-play.
- No Keeper notes data or signal reaches a Player. No backend or topic change. Complexity <= 10; no new suppressions.

## Implementation plan
1. `scenario-preparation/hooks/useKeeperNotesAutosave.ts` - in-flight promise ref, resave-confirm fix, `saveNow`, `finishEditing` built on it, `onLeave` report in the unmount cleanup.
2. `scenario-preparation/components/keeper-notes-section/keeper-notes-section.tsx` - `collapsible` prop (open state in the parent, collapsible reading subcomponent), `saveNow` on the handle, `onLeave` prop; tests and stories.
3. `scene-play/services/` new file (name the Developer's) - `FINISH_NOTES_WAIT_MS`, `settleWithin`.
4. `scene-play/providers/keeper-notes-flush/` - provider and hook per D2.
5. `scene-play/components/run-view/run-view.tsx` `KeeperNotesRegion` - the shared section with `collapsible`, ids, `keeperNotes`, and `notesVersion` from `useScene`, inside `HeadingOffsetProvider value={1}`; register with the provider; `onLeave` -> `reportLeave`. `MaterialLoadState` unchanged.
6. `scene-play/components/active-scene-header/active-scene-header.tsx` `FinishControl` - flush, then finish; `onFinished(title, { notesSaved })`.
7. `scene-play/components/active-scene-page/active-scene-page.tsx` - provider, `markUnsaved` on finish, leave reports on Scene end, Alert data to `NoActiveScene`.
8. `scene-play/components/no-active-scene/no-active-scene.tsx` - optional unsaved-notes Alert directly after the `h1`.
9. Delete `scene-play/components/keeper-notes-section/` (component, test, stories); move its Hide/Show tests to the shared section.
10. Stories: shared section "Run" variants (reading open, reading collapsed, editing, saving, failed, conflict); update run-view and active-scene-page stories.
11. E2E below, Gherkin trace comments, tick the scene-play spec.md Run notes Definition of Done items once verified.

## Reuse
- Using: shared `KeeperNotesSection`, `useKeeperNotesAutosave`, `useSaveKeeperNotes` (cache merge), `useUnsavedChangesPrompt`, `onlineManager`, `Collapsible`, `Alert`, `Button`/`buttonVariants`, `HeadingOffsetProvider`, `MaterialLoadState`, E2E fixtures `keeperNotesSection*` (e2e/fixtures/scenes.ts:27-49).
- Not using: scene-play `keeper-notes-section` (replaced); `finishEditing` for the finish (it closes the editor); the mutation cache (D2 C).

## TDD units
- Hook (fake timers, `onlineManager`): `saveNow` idle or saved -> true; pending -> sends at once (no 1 s wait), true on 200; 500 -> false and retrying; offline, 409, 400, 404, too long -> false; never sets the Done hint; never calls `onDone`. A change during an in-flight save: Done confirms only after the resave's 200; unmount sends the resave with the confirmed version. `onLeave` only when unsaved, true or false per outcome; refused and too long are not sent and give false.
- Shared section, collapsible: starts open; Hide/Show text and `aria-expanded` toggle; Edit visible while collapsed; Edit expands and opens the editor; no trigger while editing (SPL-UX-83); after Done the region is open and focus is on Edit (SP-A11Y-64); empty text "No Keeper notes yet."; a live prop change updates reading, not editing (SPL-UX-80); without `collapsible`, behavior unchanged; Edit named "Edit Keeper notes" (SP-A11Y-61).
- `settleWithin`: resolves the promise value; false at 5000 ms; false on rejection.
- Provider: no registration -> true; register and unregister; a leave report shows the Alert only when the Active Scene cache is null.
- `FinishControl`: "Finishing..." covers the flush; finish sent after the flush resolves, or after 5 s if it hangs; `notesSaved` passed through; a finish error keeps section 3 behavior.
- Page: finish with `notesSaved: false` -> "{title} finished.", the Alert and its link to the Scene page route, focus on the `h1`, the link the next focusable element (SPL-UX-82, SPL-A11Y-31); saved -> no Alert (SPL-UX-81); finished elsewhere with a false leave report -> Alert; sub-tab switch -> no Alert.
- RunView: renders the editable section from the Scene read; loading and error states unchanged.
- SPL-A11Y-30 (73.8 on Run): existing shared tests plus the collapsible-mode cases above.

## E2E coverage
- "The Keeper adds to the Keeper notes during play" -> new test in `e2e/tests/active-scene.spec.ts`: on Run, Edit, type "Lucy pocketed the key.", wait for "All changes saved", Done; read-only text shown and Edit focused; reload keeps it (SPL-UX-78). Collapse, Edit still available; while editing no Hide trigger (SPL-UX-83).
- "Keeper notes edited in another tab conflict on Run" -> new two-page test (same Keeper) in `e2e/tests/active-scene.spec.ts`: both on Run with Edit open, page A saves, page B types -> conflict Alert, nothing saved before the choice; "Keep mine" -> reload shows B's text (SPL-UX-79). Template: the Scene page stale-save test in e2e/tests/scenes.spec.ts.
- "Keeper notes reach the Keeper's other tabs live" -> new test in `e2e/tests/scene-live-updates.spec.ts`: B reading on Run, A saves, B shows the text without reloading; second case B editing keeps its typed text (SPL-UX-80); a connected Player's recorded hub frames carry no `scenes` frame and no notes text.
- SPL-UX-81 -> new test: type, then within 1 s Finish Scene -> the Scene is Finished and its Scene page shows the text.
- SPL-UX-82 -> new test: `page.route` answers the keeper-notes PUT with 500 -> Finish -> "{title} finished.", "Your latest Keeper notes weren't saved.", and "Open {title} in Scenario", which opens the Finished Scene page.
- Existing: active-scene.spec.ts:83 and :358 still pass ("Hide Keeper notes" kept); reveals.spec.ts:366 (Player sees no "Show Keeper notes") unchanged.
- Exception: the Scene finished from another window while a save is unconfirmed is covered by the page unit test; making a live finish and an unconfirmed save coincide in a browser is not deterministic.

## ADR
- none: the flush-before-finish provider is local to scene-play and easy to reverse; ADR 0037 already records that a notes save never blocks a finish. No new dependency, data model, or topic.

## Phases
- Phase 1: hook, shared section, scene-play provider, header, page, Run, stories, unit tests; checkpoint: `feat(spl-010): edit Keeper notes on Run with autosave (PBI-SPL-010)`.
- Phase 2: E2E, spec traceability, acceptance ticks; checkpoint: `test(spl-010): Keeper notes on Run E2E (PBI-SPL-010)`.

## Human decisions
- 2026-11-28, relayed by the Orchestrator: PBI-SPL-009 is merged to master; proceed as ready although /backlog derives it in-progress from the throwaway `prototype/spl-009-keeper-notes` branch.
- 2026-11-28, plan gate, the human's reply "accept", relayed by the Orchestrator as accepting the record as written, including:
  - H1 (D3): the view changes at once when another window finishes the Scene; scene-play ux.md 25.2 last bullet reworded to "Run changes to the no-Active-Scene view (section 21.1) and the waiting change is saved at once (25.3). A save that is not confirmed shows the same `Alert` on that view."
  - H2: the unsaved-notes Alert sits directly after the `h1` in `NoActiveScene`, so its link is the next focusable element (SPL-A11Y-31); 25.2 reworded from "under it" to "under the heading".
  - H3: scene-play ux.md 21.3 gains "Empty text as scenario-preparation ux section 73.1 ("No Keeper notes yet.")".
  - H4: no CONTEXT.md change for "Run"; it is a UI sub-tab label already used in code and both ux.md files, not a domain concept.
- The resave-confirm fix also changes Done on the Scene page (PBI-SPL-009 code); it restores what 73.2 already specifies.

## Revisions
