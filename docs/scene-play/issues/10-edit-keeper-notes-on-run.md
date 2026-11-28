---
id: PBI-SPL-010
status: done
blocked_by: [PBI-SPL-009]
---

# PBI-SPL-010: Edit Keeper notes on Run with autosave

## Directive
Let the Keeper add to a Scene's Keeper notes from Run during play without leaving the Active Scene. "Edit" opens the editor, changes save as the Keeper types, and "Done" returns to the read-only notes.

**Scope:**
- **Run:** the Keeper notes section gains "Edit" and "Done", with autosave through the Keeper notes endpoint, the save status, and the conflict prompt, all as recorded by the PBI-SPL-009 UX pass.
- **Live:** another Keeper tab's save refreshes the notes, without discarding the Keeper's unsaved typing.
- **Tests:** unit, Storybook, and E2E.
- **Out of scope:** Mentions (PBI-MEN-001); Beats (PBI-BEAT-002).

## Dependencies
- Blocked by: PBI-SPL-009 (the endpoint and the UX specification).
- Must merge before: None.

## Context
Read: [scene-play spec](../../../specs/scene-play/spec.md), Context (Run edits Keeper notes through Scenario Preparation's endpoint), Definition of Done, and the Keeper notes scenarios; [scene-play ux](../../../specs/scene-play/ux.md) section 21.3 and the section added by the PBI-SPL-009 UX pass.
- Keeper notes and their live signal never reach a Player.

## Verification
- [x] Run follows the UX specification for edit, autosave, Done, save status, failure, and conflict. Unit suites for the hook, the shared section (collapsible, live refresh), the flush provider, Finish, the page, Run, and NoActiveScene pass; `npm run lint`, `npm run typecheck`, and `npm run build-storybook` are clean.
- [x] Unit tests cover autosave timing, the conflict choices, and the live refresh. Full frontend suite: 355 files, 3041 tests, all passing.
- [x] Storybook stories cover the reading, editing, saving, failed, and conflict states. Added Run variants (reading open, reading collapsed, editing, saving, failed, conflict) and the UnsavedNotes view; `npm run build-storybook` succeeds.
- [x] Playwright E2E covers the scene-play scenarios "The Keeper adds to the Keeper notes during play", "Keeper notes edited in another tab conflict on Run", and "Keeper notes reach the Keeper's other tabs live". Five new tests pass with `--retries=0`; the scene-play spec Run notes Definition of Done items are ticked. Doctor verdict: "E2E can run here."

## Refinement Protocol
A change to editing on Run updates scene-play ux.md, the scene-play spec, and tests together.

## Follow-ups
- The E2E run regenerated `docs/scene-play/screenshots/spl-006-*.png`; Run now shows the "Edit" button, so the illustrations changed with the UI. No action needed.
- `active-scene.spec.ts` test 1 ("Keeper starts a Scene...") failed once in the full-file run on a cold stack (navigation after Start Scene stayed on the start page past the 5 s assertion) and passed alone on re-run. It matches the repo's documented slow-first-request flake on LocalDB, not this PBI's code; no action needed unless it recurs.
