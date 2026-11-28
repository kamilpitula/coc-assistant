# Design: PBI-MEN-001: Mention this Scene's material in Scene Keeper notes

## Triggers
- **2, shared interface or data model:** a new rich-text node in the shared allowlist. The Scene read model gains `keeperNotesMentions` and `investigatorsPresent`.
- **3, new cross-layer pattern:** a rich-text profile that limits a node to one field on both stacks, and a ScenarioPreparation port to Campaign Play for Investigator names.
- **4, ADR:** amendment 2 to ADR 0015.
- **5, two bounded contexts:** Scenario Preparation (notes and resolution) and Campaign Play (Investigator names).
- **6, Explorer open questions:**
  - how to refuse the node outside Scene Keeper notes;
  - where the typeahead gets its candidates.
- **7, new UI:** menu, chip, and toolbar button ([specs/mentions/ux.md](../../../specs/mentions/ux.md)).

## Constraints
- **[specs/mentions/spec.md](../../../specs/mentions/spec.md):** Architecture (Scope, Mention targets, Mention node, Save, Resolution, Suggestions), Constraints, Regression Guardrails, and Scenarios.
- **specs/scenario-preparation/spec.md:87:** the rich-text constraint already admits the Mention in Scene Keeper notes only.
- **ADR 0015 and its 2026-10-17 amendment:**
  - one definition on both stacks;
  - shared fixtures;
  - only properties that matter are validated.
- **ADR 0008 and ADR 0013:** cross-functionality reads go through a consumer-owned port.
  - ScenarioPreparation.Infrastructure already references CampaignPlay.Application (`CocAssistant.ScenarioPreparation.Infrastructure.csproj`).
  - The adapter precedent is `CampaignPlayCampaignKeepers.cs`.
- **ADR 0020:** Handouts are children of a Scene or an Item in one table.
- **ADR 0016:** a Scene stores its Campaign id.
- **ADR 0037:** Keeper notes carry their own version; resolution never touches it.
- **CONTEXT.md terms:** Mention (new; wording under Human decisions), Keeper notes, Non-Player Entity link, Item link, Handout, Approved Investigator, and Investigators present.
- **Game rules:** none involved; `docs/game-rules/` has no Mention concept.
- **Complexity:** cyclomatic complexity of 10 or less (CLAUDE.md).
- **UX:**
  - [specs/mentions/ux.md](../../../specs/mentions/ux.md), MEN-UX-1 to MEN-UX-9 and MEN-A11Y-1 to MEN-A11Y-7 for this PBI.
  - It amends [scenario-preparation ux](../../../specs/scenario-preparation/ux.md): section 15, the 73.2 hint and its content row, and SP-A11Y-13.

## UX
- **Selected option:** A (grouped menu and inline chips) plus C's "Mention" toolbar button.
- **Spec:** `specs/mentions/ux.md` (new).
- **Prototype:** `prototype/men-001-mentions` (8994024).

## Decisions

### D1: Limiting the Mention node to Scene Keeper notes
Every rich-text field calls the same `RichTextDocument.Validate(json)` (RichTextDocument.cs:12). The callers are:
- Scene.cs:496
- Item.cs:164 and 176
- Handout.cs:180
- NonPlayerEntityLink.cs:64
- NpcProfileValidation.cs:43
- MonsterProfileValidation.cs:36

Allowed children are listed on the parent's rule (RichTextNodeRules.cs:15-26).

| Metric | A: Named rich-text profile | B: One table plus a "no Mentions" scan in the other callers |
| --- | --- | --- |
| Consistency | + Extends the existing table-driven rules; the frontend mirrors it with the same profile name | 0 Keeps one table but adds a second check path beside Validate |
| Modifiability | + A new rich-text field defaults to Standard and refuses Mentions; the Item and NPC follow-ups opt in with one argument | - Every current and future field must remember the extra scan |
| Testability | + Fixture cases carry a profile; each pair (Standard refused, SceneKeeperNotes accepted) runs on both stacks | 0 Testable, but per caller |
| Simplicity | + One optional parameter; callers other than Scene unchanged | 0 Small scan, six call-site edits |
| Reversibility | + Dropping the profile is local to the two rules files | 0 Removing the scans touches six files |
| Security and correctness | + Fails closed: Standard never knows the node | - Fails open: a forgotten scan silently accepts Mentions |

- **Chosen:** A, decided by Modifiability and by Security and correctness (it fails closed). We give up a single static `ByType` table: it becomes one table per profile, built from one definition.
  - **Backend:**
    - `enum RichTextProfile { Standard, SceneKeeperNotes }`.
    - `RichTextDocument.Validate(string json, RichTextProfile profile = RichTextProfile.Standard)`.
    - `RichTextNodeRules.For(profile)` builds both tables from one definition. For SceneKeeperNotes only, it adds the `mention` rule, and adds `mention` to the child sets of paragraph, heading, quote, and listitem (not link).
    - Only `Scene.KeeperNotesAreValid` (Scene.cs:495, used by Create and CheckKeeperNotesSave) passes SceneKeeperNotes.
  - **Frontend:**
    - `RichTextProfile = 'standard' | 'sceneKeeperNotes'` and `richTextNodesFor(profile)` in `frontend/src/shared/services/richText.ts`.
    - A `profile` prop, default 'standard', on `RichTextEditor` and `RichTextView`.
- **Rejected:** B. It fails open and multiplies call sites. The Developer must not reintroduce it.
- **Rejected:** a free-form allowed-node-set parameter (`Validate(json, IReadOnlySet<string>)`). It is speculative generality: it exposes child-set wiring to callers for one real variant. The Developer must not reintroduce it.

### D2: Where the typeahead gets this Scene's material (MEN-001 only)
What the Scene read already carries:
- Non-Player Entity links with live profile summaries (NonPlayerEntityLinkView.cs:7).
- Item links with name, holder, and Handouts (ItemLinkView.cs:4).
- The Scene's own Handouts (SceneView.cs:10-21).

It does not carry the Investigators present. Approved Investigator names are already on the client (`frontend/src/campaign-play/hooks/useApprovedInvestigatorNames.ts:9`, `investigatorNames.ts:9`).

| Metric | A: Client composes from the Scene read plus roster; the Scene read adds `investigatorsPresent` | B: Build `GET /campaigns/{id}/mention-targets` now | C: Server adds `mentionCandidates` to the Scene read |
| --- | --- | --- | --- |
| Consistency | + Reuses existing reads and the roster pattern used for Item holders | 0 It is the spec's endpoint, but MEN-002's | - A third shape the spec does not define; duplicates data already in the read |
| Modifiability | + MEN-002 adds the endpoint for the rest of the Campaign; this Scene's group stays as is | 0 MEN-002 becomes frontend-only | - Removed again or duplicated when MEN-002 lands |
| Testability | + A pure `sceneMentionCandidates(scene, names)` function, unit-tested | 0 Needs integration plus client tests | 0 Integration tests |
| Simplicity | + One new array field; no new endpoint | - A new Keeper-only endpoint outside this PBI's scope | 0 A new projection |
| Reversibility | + Trivial | 0 The endpoint is public API | - Public API to remove later |
| Security and correctness | + Same Keeper-only read; the roster is already visible to the Keeper | + Keeper-only by spec | + Keeper-only |

- **Chosen:** A, decided by Simplicity and by scope (the PBI rules out the rest of the Campaign). We give up a single server source for candidates until MEN-002.
- **Rejected:** B. It pulls MEN-002 into this PBI. The Developer must not reintroduce it.
- **Rejected:** C. It is a read shape the spec does not define, and MEN-002 would make it redundant. The Developer must not reintroduce it.

### D3: How resolution reads target names

| Metric | A: Reuse existing directories plus one new Handout directory | B: One new `IMentionNames` read port over EF for all types |
| --- | --- | --- |
| Consistency | + INonPlayerEntityDirectory (already used by ToDetailAsync, SceneService.cs:234) and IItemDirectory (EfItemDirectory.cs) are the existing Campaign-scoped name reads | 0 A new port beside existing ones that already answer most of it |
| Modifiability | + Each type changes in its own directory | 0 One place, but duplicates directory queries |
| Testability | + Resolver unit-tested with fakes of small ports | + Same |
| Simplicity | + Only Handouts need a new query | - Five new queries |
| Reversibility | + Local | + Local |
| Security and correctness | + Every directory filters by Campaign id in the query | + Same, if written so |
| Performance | 0 At most 4 queries per Scene read, and only when the notes hold Mentions of those types; Campaign-wide lists are small | + Id-filtered queries |

- **Chosen:** A, decided by Consistency and Simplicity. We give up id-filtered queries; this is acceptable at Campaign scale, to be revisited only with evidence.
  - Add `IHandoutDirectory.ListByIdsAsync(campaignId, handoutIds)` returning `(Id, Title, OwnerType, OwnerId)`, scoped to the Campaign through the owning Scene or Item (`EfHandoutDirectory`).
- **Rejected:** B. It duplicates existing directories. The Developer must not add it.

### D4: Refreshing a Mention's lastKnownName

| Metric | A: Never refresh (name at insertion) | B: Refresh in the document handed to the editor on open | C: Server rewrites stored notes on read or save |
| --- | --- | --- | --- |
| Consistency | 0 Satisfies "when the Mention was made" only | + Matches spec "made or last resolved" | - Violates ADR 0015, which stores the validated text unchanged |
| Modifiability | + Nothing to maintain | + One pure function | - Couples reads to writes |
| Testability | + Nothing new to test | + Pure-function unit test | 0 Needs integration tests |
| Simplicity | + Nothing to build | + No extra save and no Lexical tags; saved with the Keeper's next real edit | - Version bumps and conflicts caused by reads |
| Reversibility | + Nothing to undo | + Local to one function | - Rewritten notes cannot be un-rewritten |
| Security and correctness | 0 Removed may show a stale old name | + Removed shows the last resolved name | - Read-side writes race with autosave (ADR 0037) |

- **Chosen:** B, decided by Consistency with the spec and by the correctness of the Removed label. We give up refreshes for notes that are never reopened for editing.
  - `withResolvedMentionNames(document, mentions)` sets lastKnownName for entries with a non-null name before the editor mounts. It is not reported as a change.
- **Rejected:** A. It leaves stale Removed labels, which the spec rules out. The Developer must not reintroduce it.
- **Rejected:** C. It contradicts ADR 0015 and ADR 0037. The Developer must not reintroduce it.

### Single-option decisions
- **Investigator names:**
  - A new consumer-owned port `IInvestigatorNames` in ScenarioPreparation.Application: `Task<IReadOnlyDictionary<Guid, string>> ApprovedNamesAsync(Guid campaignId, CancellationToken cancellationToken)`.
  - Its adapter, `CampaignPlayInvestigatorNames` in ScenarioPreparation.Infrastructure, wraps `ApprovedInvestigatorQuery` (ApprovedInvestigatorQuery.cs:10).
  - It is registered beside ICampaignKeepers (ScenarioPreparationInfrastructureServiceCollectionExtensions.cs:26).
  - Why: ADR 0008 and ADR 0013 and the Scene Play precedent (CampaignPlayAdapters.cs:21) already fix this.
- **Mention JSON:** `{ "type": "mention", "version": 1, "targetType", "targetId", "lastKnownName", "ownerType"?, "ownerId"? }`.
  - `targetType` is one of Investigator, HumanNpc, MythosCreature, Item, Handout.
  - Ids are GUID strings.
  - `lastKnownName` is a string of 1-200 UTF-16 code units (the same count as JS `.length`).
  - A Handout requires `ownerType` (Scene or Item) and an `ownerId` GUID. Any other type must not carry them.
  - The node is a leaf.
  - Why: the spec fixes the fields, and strictness keeps the two validators in step.
- **Mention extraction:** a pure `KeeperNotesMentions.Extract(json)` in ScenarioPreparation.Domain returns distinct targets. Malformed or null notes give none. Why: the domain already owns the JSON walk.
- **Resolution entry point:**
  - A `KeeperNotesMentionResolver` application class called from `SceneService.ToDetailAsync` (SceneService.cs:230).
  - It is skipped when the notes hold no Mention.
  - Why: both surfaces use the same Scene read (the Scene page, and Run through `useScene` in active-scene-page.tsx:317).
- **Wire shape:**
  - `SceneResponse` (SceneResponses.cs:10) gains `InvestigatorsPresent: Guid[]` and `KeeperNotesMentions: [{ targetType, targetId, ownerType, ownerId, name }]`. The owner fields are null except for Handouts.
  - The zod `sceneSchema` (sceneApi.ts:57) mirrors both.
- **Handout resolution:** the name is non-null only when the Handout exists in this Campaign under the stored owner. Why: MEN-003 navigates by owner.
- **Resolved names in the UI:**
  - Resolved names reach chips through a React context `MentionNamesProvider`, set by `KeeperNotesSection` and keyed by (targetType, targetId). Why: the Lexical decorator renders deep inside the composer.
  - A missing entry renders the stored lastKnownName as a live chip. Why: own saves put notes into the cache without resolution (scenario-preparation ux 73.2, "Own saves").
- **Typeahead:** `LexicalTypeaheadMenuPlugin` (spec Suggestions) with a custom trigger:
  - up to 40 characters, spaces and punctuation allowed;
  - closes on two spaces or a new line;
  - never opens inside a link.
- **Toolbar:** `rich-text-toolbar` gets one optional plain button, "mention", shown only for the sceneKeeperNotes profile. It is `aria-disabled` inside a link.
- **Empty documents:**
  - A document whose only content is a Mention is not empty.
  - Frontend `isEmptyRichText` (richText.ts:84) and backend `HasVisibleText` (RichTextDocument.cs:34) both count a `mention` node, and a shared `textPresence` fixture proves it.
  - Why: otherwise a Mention-only note would save as null.
- **Live updates:** none new. Renames and deletes show on the next Scene read: the default staleTime of 0 refetches on mount, and the `scenes` topic refetches the Scene.

## Patterns
- **Used:** Adapter, at ScenarioPreparation.Infrastructure `CampaignPlayInvestigatorNames`.
  - Force: Campaign Play's `ApprovedInvestigatorQuery` interface does not match the consumer-owned port.
  - Precedent: CampaignPlayCampaignKeepers.cs and CampaignPlayAdapters.cs:21.
- **Used (library):** Lexical DecoratorNode for the Mention. Force: an atomic inline node that renders React.
- **Rejected:**
  - **Strategy per target type for resolution:** five fixed types in one switch expression stay within complexity 10, and "another type later" is not a force.
  - **Strategy or Decorator for rich-text profiles:** one enum value selects a prebuilt rules table; there is no behavior to vary.
  - **Observer or a new SignalR topic for renames:** the spec requires the current name on read, not a live push, and the existing `scenes` refetch is enough.
  - **Composite:** the JSON tree walk is a recursion over the existing document, with no new part-whole types.

## Invariants
- The Standard profile never accepts `mention`.
  - Only Scene Keeper notes (Scene create and the Keeper notes save) validate with SceneKeeperNotes.
  - Every other rich-text field refuses a Mention with 400.
- A Mention inside a `link` is refused with 400 (Human decisions, gate 2). The "@" menu never opens inside a link, and the Mention button is unavailable there.
- A save checks a Mention's shape only and never looks a target up (spec Save).
- Resolution always filters by the Scene's Campaign.
  - These resolve to null: missing targets, targets in another Campaign, Investigators who are not Approved, and Handouts under the wrong owner.
  - No name from another Campaign is ever returned.
- `keeperNotesMentions` and `investigatorsPresent` appear only in the Keeper-only Scene read. Players keep getting 404.
- Resolution and the lastKnownName refresh never change the stored notes, `NotesVersion`, or the Scene version, and never trigger a save on their own.
- A Mention adds no Scene link, Reveal, or any other Scene change.
- A Mention-only document is not empty on either stack.
- The frontend and backend agree through `specs/scenario-preparation/rich-text-fixtures.json`.

## Implementation plan
1. **Fixtures:**
   - Add a `profile` field to the cases in `specs/scenario-preparation/rich-text-fixtures.json`, defaulting to "standard".
   - Add Mention cases:
     - accepted in sceneKeeperNotes and refused in standard;
     - an invalid targetType or id;
     - an empty or 201-character name;
     - missing or extra owner fields;
     - a Mention inside a link;
     - a Mention with children.
   - Add a Mention-only `textPresence` case.
   - Update both fixture runners (`richTextFixtures.test.ts`, `RichTextDocumentTests.cs`) to pass the profile.
2. **Backend domain:**
   - `RichTextProfile`, `RichTextNodeRules.For(profile)`, the mention rule, and `Validate(json, profile)`.
   - `HasVisibleText` counts Mentions.
   - `KeeperNotesMentions.Extract`.
   - `Scene.KeeperNotesAreValid` passes SceneKeeperNotes.
3. **Backend application:**
   - `IInvestigatorNames`, `IHandoutDirectory`, and `KeeperNotesMentionResolver`.
   - `SceneDetailView` gains `InvestigatorsPresent` and `KeeperNotesMentions`.
   - `SceneService` takes the resolver.
4. **Backend infrastructure and controllers:** `CampaignPlayInvestigatorNames`, `EfHandoutDirectory`, the DI registrations, and the `SceneResponse` mapping.
5. **Frontend shared:**
   - The profile and `richTextNodesFor`.
   - `MentionNode`, `mention-chip`, and `MentionNamesProvider`.
   - `isEmptyRichText`.
   - The editor and view `profile` prop.
   - The toolbar Mention button.
   - The `mention-menu` typeahead plugin.
6. **Frontend scenario-preparation:**
   - The `sceneSchema` fields.
   - `sceneMentionCandidates` and `withResolvedMentionNames`.
   - `KeeperNotesSection` wiring: profile, provider, candidates, and the hint copy.
   - The Scene page and Run pass the data.
7. **Docs and tests:**
   - The CONTEXT.md Mention entry (wording under Human decisions).
   - Integration and E2E tests.
   - The PBI Verification checkboxes.

## Reuse
- **Using:**
  - `INonPlayerEntityDirectory.ListForCampaignAsync` and `IItemDirectory.ListForCampaignAsync` for names.
  - `ApprovedInvestigatorQuery`, through an adapter.
  - `useApprovedInvestigatorNames` for client Investigator names and Item holders.
  - The Scene read's links and Handouts for candidates.
  - `e2e/fixtures/prepared-scenario.ts:51-68` API helpers with a Keeper bearer.
  - The 400-refusal pattern in `e2e/tests/scenes.spec.ts:236-271`.
- **Not using:**
  - `HandoutOwnerLocator`: it needs a Scenario id and does a Keeper check per call, while resolution needs a batch lookup by id.
  - `Badge`: it cannot wrap.
  - The prototype code: it was written under prototype rules and must be rewritten.

## TDD units
- **Backend:**
  - **Validation:**
    - Validate with Standard refuses `mention` anywhere.
    - SceneKeeperNotes accepts it in paragraph, heading, quote, and listitem, and refuses it inside a link and with children.
    - Each property rule holds: targetType, ids, a name of 1-200 characters, and owner fields per type.
  - **Content and extraction:**
    - HasVisibleText is true for a Mention-only document.
    - Extract returns distinct targets, and none for null or malformed notes.
  - **Callers:**
    - Scene.CheckKeeperNotesSave and Scene.Create accept Mentions.
    - Item, Handout, NonPlayerEntityLink, NpcProfile, and MonsterProfile validation refuse them.
  - **Resolver:**
    - a current name per type;
    - null for a missing target;
    - null for another Campaign's id, for each type;
    - null for a Submitted Investigator;
    - null for a Handout under the wrong owner;
    - no lookups when there are no Mentions.
  - **Adapter:** maps the approved-Investigator query.
- **Frontend:**
  - **Rich text:**
    - `richTextNodesFor` per profile.
    - `isEmptyRichText` with only a Mention.
    - Pasting a Mention into a Standard editor gives plain text.
  - **Candidates (`sceneMentionCandidates`):**
    - a Prepared Scene uses Approved Investigators, and Active and Finished Scenes use the Investigators present;
    - a profile linked twice appears once;
    - linked Items' Handouts are included with the owner detail;
    - sort order per ux.md 4.2.
  - **Trigger and filter:**
    - The trigger function handles a word start, inside a word, inside a link, spaces, and two spaces.
    - The filter is case-insensitive and matches anywhere in the name.
  - **Names:**
    - `withResolvedMentionNames` leaves removed and unresolved Mentions unchanged.
    - The chip shows the current name, Removed, or, with no entry, the lastKnownName.
  - **Menu:** the empty, no-match, Investigators loading, and Investigators failed states, and the live-region text.
  - **Toolbar Mention button:**
    - present only for the sceneKeeperNotes profile;
    - no `aria-pressed`;
    - inserts "@" with the spacing rules;
    - `aria-disabled` inside a link.
  - **Hint copy:** update `keeper-notes-section.test.tsx:100`.
  - **UX criteria:** MEN-UX-1 to MEN-UX-9 and MEN-A11Y-1 to MEN-A11Y-7, as observable component tests.
- **Storybook:** as listed in ux.md section 10.

## E2E coverage
- **"The Keeper mentions a linked Non-Player Entity"** -> new `e2e/tests/mentions.spec.ts`. Covers MEN-UX-1, 3, 4, and 6.
  1. Link "Mr. Knott" to the Scene.
  2. Edit the Keeper notes, type "@kno", and press Enter.
  3. Wait for "All changes saved", then reload.
  4. Expect the chip "Mr. Knott".
- **Toolbar button** -> a step in the same spec: select Mention and choose a row (MEN-UX-5).
- **"A Mention shows the target's current name"** -> rename the Item on its page, return to the Scene, and expect the new name on the chip (MEN-UX-6).
- **"A Mention of a deleted target shows as removed"** -> delete "Mr. Knott" (the Scene is Prepared, so the delete is allowed), open the Scene, and expect "Removed: Mr. Knott" with no link role (MEN-UX-7).
- **"A save with a Mention of a deleted target is accepted"** -> insert a Mention of "Walter's ring", delete the Item through the API with the Keeper bearer, type more, and expect the status "All changes saved" (MEN-UX-8).
- **"Mentions are refused outside Scene Keeper notes"** -> an API PUT of Item Keeper notes containing a mention node returns 400, and the Item is unchanged. Follows the pattern in scenes.spec.ts:265.
- **"Mentions never resolve across Campaigns"**:
  1. The same Keeper creates Campaign B with an Item.
  2. Through the API, the Keeper saves Campaign A Scene notes with a Mention of that Item's id.
  3. Opening the Scene shows "Removed: {name}".
  4. The API Scene read has `name: null`, and the name does not appear in the response body.
- **Run surface:** one step showing a chip in Run's Keeper notes (the shared section, scene-play ux section 25).
- **Exceptions:** none.

## ADR
- **Amend ADR 0015** (amendment 2, PBI-MEN-001):
  - rich-text profiles (Standard and SceneKeeperNotes);
  - the Mention node, its shape and validated properties, and its allowed parents (not link);
  - fixture cases carry a profile;
  - a Mention counts as content.
- **No new ADR:** the port follows ADR 0008 and ADR 0013.

## Phases
- **Phase 1:** fixtures, both validators, the profiles, Scene opt-in, and the Mention-only content rule. Checkpoint: `feat(men-001): Mention node in Scene Keeper notes only (PBI-MEN-001)`.
- **Phase 2:** resolution (port, adapter, Handout directory, resolver, Scene read fields), with unit and integration tests. Checkpoint: `feat(men-001): resolve Keeper notes Mentions in the Scene read (PBI-MEN-001)`.
- **Phase 3:** the frontend node, chip, and provider, the view and editor profile, and the schema. Checkpoint: `feat(men-001): show Mentions in Keeper notes (PBI-MEN-001)`.
- **Phase 4:** the typeahead, the toolbar button, candidates, section wiring on the Scene page and Run, and Storybook. Checkpoint: `feat(men-001): insert Mentions with @ and the toolbar (PBI-MEN-001)`.
- **Phase 5:** CONTEXT.md, E2E, and the PBI checkboxes. Checkpoint: `test(men-001): Mentions E2E (PBI-MEN-001)`.

## Notes for later PBIs
- **MEN-003:** the page of a Scene-owned Handout needs the Scenario id. Extend the resolution entry there (for example with `ownerScenarioId`), not in this PBI.

## Human decisions
- **2026-11-29, UX gate 1, prototype:** "create prototype". It was built on `prototype/men-001-mentions` (8994024).
- **2026-11-29, UX gate 1, selection:** "A but add toolbar button, accept the wording".
  - Selected: Option A plus Option C's "Mention" toolbar button only, not C's type-first menu.
  - Option B and C's type-first menu are rejected ([ux.md](../../../specs/mentions/ux.md) section 1).
- **2026-11-29, UX gate 1, CONTEXT.md entry (for the Developer to add):** **Mention**: "A reference in Scene Keeper notes to an Investigator, Non-Player Entity, Item, or Handout, shown with its current name." _Avoid_: tag, reference; and 'link' for a Mention itself (a Mention is not a Non-Player Entity link or Item link, and adds none).
- **2026-11-29, plan gate, decision 1:** "refuse it". A Mention inside a web link is refused.
  - The mentions spec now reads "allowed wherever text is allowed except inside a link".
  - The matching invariant above stands.
- **2026-11-29, plan gate, decision 2:** "accept". The scenario-preparation ux amendments (section 15, the 73.2 hint and its content row, SP-A11Y-13) are applied as drafted.
- **2026-11-29, plan gate:** "in general: approved". Covers the UX spec, this record, and the ADR 0015 amendment.

## Revisions
