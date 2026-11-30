# Design: PBI-MEN-002: Mention anything in the Campaign from Scene Keeper notes

## Triggers
- 2 Shared interface/data model: IHandoutDirectory gains a Campaign-wide listing; ItemSummary gains the holder; MentionCandidate (shared frontend type) gains group and subheading; new endpoint shape.
- 3 New cross-layer pattern: a Keeper-only Campaign-level read feeding a client-ranked typeahead.
- 6 Explorer open questions with competing answers (filtering location, Investigator source, owner titles, dedupe).
- 7 UI: the Rest-of-the-Campaign group (UX Option C selected by the human).

## Constraints
- ADR-0013: Keeper check first; Player, other Keeper, missing Campaign all get the same 404 (ItemService.cs:3-6, 42-46).
- ADR-0023: every Scenario Preparation endpoint has an authorization-matrix row; the completeness test fails otherwise (ScenarioPreparationAuthorizationMatrixTests.cs:32-40, 231).
- ADR-0020: one Handouts table, exactly one owner (Handout.cs:3-21); Campaign scope runs through the owner (EfHandoutDirectory.cs:24-41).
- specs/mentions/spec.md: Suggestions, Constraints (Keeper-only, Approved only), Regression Guardrails. No game rules apply (Mentions are a product concept, CONTEXT.md:101-103).
- CONTEXT.md terms: Mention, Non-Player Entity, Approved Investigator, Investigators present, Handout (Scene or Item owner).
- Existing patterns: Keeper-only Campaign GET (ItemsController.cs:18-32 + ItemService.cs:42-46); per-kind read ports ordered by name then id (IItemDirectory.cs:9, INonPlayerEntityDirectory.cs:12); Approved names port (IInvestigatorNames.cs:9); per-resource api file with queryKeys + zod (itemApi.ts:13-38, sceneApi.ts:39) and hooks/useX.ts (hooks/useItems.ts).
- Complexity <= 10 (frontend/eslint.config.js:25; CA1502); no new suppressions.

## UX
- Selected option: C, search-gated Rest group with owner subheadings - `specs/mentions/ux.md` (updated). Defaults: an ambiguous Scene title gets "(Scenario title)", gate at 1 character, hint copy "...to mention people and material.". No prototype.

## Decisions

### D1: Where the menu's Investigator names come from
| Metric | A: mention-targets returns investigators; the menu's single source | B: keep useApprovedInvestigatorNames; drop investigators from the endpoint |
| --- | --- | --- |
| Consistency | + matches the spec Suggestions shape; server-side Approved filter, as the resolver does (KeeperNotesMentionResolver.cs:39) | 0 reuses the roster hook (useApprovedInvestigatorNames.ts:9-24) but needs a spec amendment |
| Modifiability | + one query feeds both groups and Item holders | - two sources with two loading states to reconcile |
| Testability | + "Submitted never offered" checked by an endpoint integration test | - Approved filter lives only in client code |
| Simplicity | + one loading state for the menu | - menu combines two queries |
| Reversibility | + easy | + easy |
| Security and correctness | + Approved-only enforced server-side (spec Constraints) | 0 roster is not secret, but the constraint is client-enforced |

- **Chosen:** A, because of testability and server-side enforcement of the Approved-only constraint - giving up reuse of the roster query already cached on the page.
- **Rejected:** B - leaves Approved-only enforced only on the client and contradicts the spec shape. The Developer must not keep useApprovedInvestigatorNames in MentionEditorMenu (keeper-notes-section.tsx:322).

### D2: Campaign-wide Handouts with owner titles
| Metric | A: IHandoutDirectory.ListForCampaignAsync (two owner projections) | B: new IMentionTargetDirectory read model for all four kinds |
| --- | --- | --- |
| Consistency | + same port, same two-projection shape as ListByIdsAsync (EfHandoutDirectory.cs:16-46) | - a second way to list NPEs and Items beside existing directories |
| Modifiability | + each kind stays in its own port | - one class changes for every kind |
| Testability | + service tested with in-memory fakes, as KeeperNotesMentionResolverTests.cs:15-69 | 0 testable only against the DB |
| Simplicity | + one method plus a record | - duplicates existing projections |
| Reversibility | + additive | 0 additive |
| Security and correctness | + Campaign scope through the owner join, as today | 0 same, but re-implemented |
| Performance | 0 two indexed queries plus a Scenario join | 0 similar |

- **Chosen:** A, because of consistency and modifiability - giving up a single-query read model.
- **Rejected:** B - duplicates INonPlayerEntityDirectory and IItemDirectory. The Developer must not reintroduce it.

### D3: Filtering and ranking location
| Metric | A: server returns full lists; client filters, ranks, dedupes | B: server-side search `?q=` per keystroke |
| --- | --- | --- |
| Consistency | + spec says the client ranks; the menu already filters client-side (mention-menu.tsx:83-91) | - new async typeahead pattern |
| Modifiability | + ranking changes are frontend-only | - ranking split across tiers |
| Testability | + pure functions, unit-tested | - needs debounce and race tests |
| Simplicity | + one GET per editor open | - debounce, cancellation, loading flicker |
| Reversibility | + `?q=` can be added later | 0 |
| Security and correctness | + same authorization | + same |
| Performance | 0 Campaigns hold tens to low hundreds of targets; one small payload | + scales to very large Campaigns we do not have |

- **Chosen:** A, because of simplicity and consistency with the spec - giving up scaling to very large Campaigns.
- **Rejected:** B - speculative at current Campaign sizes. The Developer must not add a query parameter.

### D4: Where grouping, order, dedupe, and the gate live (removes the duplicated group order)
| Metric | A: candidates arrive in menu order carrying `group` and `subheading`; menu renders consecutive runs; one pure filter+gate function | B: menu keeps GROUP_ORDER and computes Rest, owner subheadings, and dedupe itself |
| --- | --- | --- |
| Consistency | + extends sceneMentionCandidates (mentionCandidates.ts:129-139) as the single owner of order | - keeps the duplicate at mention-menu.tsx:24-29 vs mentionCandidates.ts:16-28 |
| Modifiability | + the shared menu holds no domain ordering | - domain order in a shared component |
| Testability | + order, dedupe, gate, ambiguity are pure unit tests | - only through component render tests |
| Simplicity | + removes GROUP_ORDER and the duplicated filter (mention-menu.tsx:83-91 vs :207-210) | - grows MentionMenuList past complexity 10 |
| Reversibility | + easy | + easy |
| Security and correctness | + options order equals rendered order by construction | - two orderings can drift and break aria-activedescendant |

- **Chosen:** A, because of simplicity and the complexity limit - giving up nothing material.
- **Rejected:** B. The Developer must not keep GROUP_ORDER in the menu.

### D5: Disambiguating a shared Scene title
| Metric | A: owner carries `scenarioTitle`; client appends it only when ambiguous | B: server pre-formats `owner.title` as "Title (Scenario)" |
| --- | --- | --- |
| Consistency | + server returns data, client composes copy (ux.md owns copy) | - UI copy on the server |
| Modifiability | + copy and ambiguity rule are frontend-only | - a copy change needs a backend change |
| Testability | + pure unit test | 0 integration test |
| Simplicity | 0 one extra field | 0 same |
| Reversibility | + easy | 0 |
| Security and correctness | + same | + same |

- **Chosen:** A, because of consistency and modifiability - giving up a shape the spec did not list (spec Suggestions amended).
- **Rejected:** B. The Developer must not format copy on the server.

### Single-option decisions
- Endpoint: new MentionTargetsController, `[Route("api/campaigns/{campaignId:guid}/mention-targets")]`, `[HttpGet]`, mirroring ItemsController.List (ItemsController.cs:18-32): 401 without an account; service null -> 404.
- Response: `{investigators:[{id,name}], nonPlayerEntities:[{id,type,name}], items:[{id,name,holder:{investigatorId}|null}], handouts:[{id,title,kind,visibility,owner:{type,id,title,scenarioTitle}}]}`; `scenarioTitle` is null for an Item owner; each list ordered by name or title, then id.
- Application: MentionTargetService.ListAsync(campaignId, callerAccountId) runs ICampaignKeepers.IsKeeperAsync first and returns null otherwise (ItemService.cs:42-46); then IInvestigatorNames.ApprovedNamesAsync, INonPlayerEntityDirectory.ListForCampaignAsync, IItemDirectory.ListForCampaignAsync, IHandoutDirectory.ListForCampaignAsync into a MentionTargets record. Investigators sorted by name then id; Handouts by title then id.
- Item holder: ItemSummary gains `Guid? HolderInvestigatorId`, projected in EfItemDirectory (EfItemDirectory.cs:23). The Items list response is unchanged because it maps explicitly (ItemsController.cs:31).
- Handout record: `CampaignHandout(Guid Id, string Title, HandoutKind Kind, HandoutVisibility Visibility, MentionOwnerType OwnerType, Guid OwnerId, string OwnerTitle, string? ScenarioTitle)` in IHandoutDirectory.cs. Scene owners join Scenes (Campaign-scoped) then Scenarios for the title; Item owners join Items (Campaign-scoped).
- Handout `kind` and `visibility` serialize as in the existing Handout summary (sceneApi.ts:39 schema); unused in MEN-002, required by the spec shape.
- Frontend data: new `scenario-preparation/services/mentionTargetApi.ts` (zod strictObject, mentionTargetQueryKeys, getMentionTargets with apiFetch + authHeaders as sceneApi.ts) and `hooks/useMentionTargets.ts`, with the query options of useItems.ts. No live updates: the list refetches when the editor next opens.
- Dedupe key: the existing scheme `{targetType}:{id}` / `Handout:{id}` (mentionCandidates.ts:35, 42, 71, 92); Rest rows whose key is in This Scene are dropped.
- Ambiguity is computed over all Scene owners in the response, so it is stable while filtering.
- Menu state prop: `investigatorsState` becomes `targetsState: 'ready' | 'loading' | 'failed'`; one query feeds the Investigators subheading and Rest.
- Group aria-label: "{group heading}: {subheading}", e.g. "This Scene: Items" (MEN-A11Y-1).

## Patterns
- **Used:** none new. MentionTargetService is a plain application service composing four ports, as KeeperNotesMentionResolver does (KeeperNotesMentionResolver.cs:12-29).
- **Rejected:** Strategy per target type for row building - four small builders and the groupOrder switch (mentionCandidates.ts:16-28) stay simple; D4 removes the menu's copy.
- **Rejected:** Composite for group/subheading/row - two fixed levels; a flat ordered array with group and subheading fields suffices.
- **Rejected:** Observer via the SignalR signal port (ADR-0036) to push target changes - no requirement for live updates; refetch on editor open suffices.
- **Rejected:** Decorator or Proxy caching on the directories - TanStack Query client caching suffices.
- **Rejected:** Builder for the response - it is a flat record map.

## Invariants
- The Keeper check runs before any target is read; Player, another Campaign's Keeper, and a missing Campaign get an identical 404 with no prepared text (authorization matrix :50-72, 101-104).
- Only Approved Investigators are returned (IInvestigatorNames.ApprovedNamesAsync). Every returned row belongs to the route's Campaign; Handouts are scoped through their owner.
- No key appears in both groups. The `options` given to LexicalTypeaheadMenuPlugin are exactly the rendered rows, in rendered order.
- A bare "@" renders no Rest rows; from one typed character Rest rows render.
- The inserted Mention node shape (targetType, targetId, lastKnownName, ownerType, ownerId) is unchanged.
- Complexity <= 10 with no new suppressions or baseline entries.

## Implementation plan
1. Backend Application: ItemSummary + HolderInvestigatorId; CampaignHandout + IHandoutDirectory.ListForCampaignAsync; MentionTargets record + MentionTargetService - ports first so the service is testable with fakes.
2. Backend Infrastructure: EfItemDirectory projects the holder; EfHandoutDirectory.ListForCampaignAsync with two projections (Scene+Scenario, Item); register MentionTargetService in DI where ItemService is registered.
3. Backend Controllers: MentionTargetsController and response records.
4. Integration tests: matrix row `GET campaign + "/mention-targets"`; MentionTargetApiTests (Keeper shape and order, Submitted Investigator absent, Handout owners and scenarioTitle, Player and another Keeper 404 as ItemApiTests.cs:185-216).
5. Frontend data: mentionTargetApi.ts + useMentionTargets.ts.
6. Frontend candidates: MentionCandidate gains `group: 'scene' | 'campaign'` and `subheading: string`. sceneMentionCandidates fills them, taking names from the targets; new pure campaignMentionCandidates(targets, sceneCandidates) builds Rest rows (dedupe, type order, owner subheadings with Scene owners then Item owners, name sort, ambiguity suffix, details); pure visibleMentionCandidates(candidates, query) applies the filter and the gate.
7. mention-menu: remove GROUP_ORDER; render group headings and subheading runs from the candidate order; `options` and `shown` both use visibleMentionCandidates; a pure mentionMenuNotices(...) picks the empty, no-match, hint, loading, and failed rows so MentionMenuList stays <= 10; `targetsState` prop; group aria-labels.
8. keeper-notes-section MentionEditorMenu: useMentionTargets replaces useApprovedInvestigatorNames; concatenate scene and campaign candidates.
9. Storybook stories (ux.md section 10) and E2E.

## Reuse
- Using: IInvestigatorNames, INonPlayerEntityDirectory, IItemDirectory, ICampaignKeepers, the EfHandoutDirectory projection shape, the ItemsController/ItemService authorization template, matrix Rows(), KeeperNotesMentionResolverTests in-memory fakes, sceneMentionCandidates, MentionMenuList, apiFetch/authHeaders.
- Not using: useApprovedInvestigatorNames in the menu (D1); ListByIdsAsync for listing (needs ids); getItems/itemApi (no holder, a second request).

## TDD units
- MentionTargetService: a non-Keeper gets null and no directory is called; the Keeper gets all four lists, Investigators by name then id, Handouts by title then id.
- EfHandoutDirectory.ListForCampaignAsync (integration): both owner types; another Campaign's Handouts excluded; scenarioTitle set for Scene owners, null for Item owners.
- EfItemDirectory: holder projected; Items list response unchanged.
- campaignMentionCandidates: drops This Scene keys; Prepared Scene gives no Rest Investigators; Active Scene gives the non-present Approved ones; type order; owner subheadings Scene before Item, sorted; rows by name; ambiguous Scene titles get "(Scenario)", unique ones do not; details "Approved Investigator", "Item, held by X", "Handout of {owner}".
- visibleMentionCandidates: empty query gives only scene rows; one character includes Rest; case-insensitive substring; order preserved.
- mentionMenuNotices: every state row of ux.md 4.2 States (bare/typed x loading/failed/empty/no match; hint omitted when Rest is empty and loaded).
- MentionMenuList: Rest heading follows This Scene; group aria-labels "This Scene: Items" and "Rest of the Campaign: Items"; live region counts both groups; arrows wrap across groups; option ids match rendered order (MEN-A11Y-1, MEN-A11Y-4).
- mentionTargetApi: zod parse; null on 404 as the existing api pattern.
- MentionEditorMenu: while loading or failed, This Scene's NPEs, Items, and Handouts stay selectable (MEN-UX-15).

## E2E coverage
- e2e/tests/mentions.spec.ts: add PBI-MEN-002 traceability lines to the header (:15-20).
- "This Scene's material is suggested first" -> type "@walter": "Walter Corbitt's diary" in group "This Scene: Items" before "Walter's ring" in "Rest of the Campaign: Items" (MEN-UX-10, MEN-UX-14); a step shows a bare "@" with the hint and no Rest rows (MEN-UX-13).
- "Only Approved Investigators can be mentioned" (amended: Prepared Scene) -> bare "@" offers "Harvey Walters", not "Lucy Ward" (Submitted); a step on an Active Scene without Harvey present: "@ha" offers him under Rest, "@lu" shows "No matches." (MEN-UX-2).
- "Mention targets are the Keeper's alone" -> mention-targets with the Player's API context and another Campaign's Keeper's context returns 404; the Keeper gets 200 (spec Definition of Done).
- A Rest Handout grouped by owner -> "@" plus a fragment shows "Handouts of {Item name}" and inserts a chip (MEN-UX-10).

## ADR
- none: the endpoint follows the existing Keeper-only Campaign GET pattern (ADR-0013, ADR-0023), the port changes are additive, and the spec already records client-side ranking; nothing is hard to reverse.

## Phases
- Phase 1: backend port, service, controller, unit and integration tests; checkpoint: feat(men-002): mention-targets endpoint (PBI-MEN-002)
- Phase 2: frontend data, candidates, menu, stories, unit tests; checkpoint: feat(men-002): Rest of the Campaign in the Mention menu (PBI-MEN-002)
- Phase 3: E2E; checkpoint: test(men-002): E2E for Campaign-wide Mentions (PBI-MEN-002)

## Human decisions
- 2026-11-29: the human chose to proceed from master although /backlog reported PBI-MEN-001's branch unmerged; design against master only.
- 2026-11-29 UX: "C, no prototype, use default answers". Option C selected. Rejected: Option A (Rest shown on a bare "@") for the long unfiltered list; Option B (flat Handouts, owner in the detail line) because it contradicts "grouped by owner". Defaults: "(Scenario title)" only when a Scene title is ambiguous; gate at 1 character; hint copy "...to mention people and material.".
- 2026-11-29 plan gate: "approved". Approves D1-D5, the amended mention-targets shape in specs/mentions/spec.md (Suggestions), and the Gherkin step "And the Scene is Prepared" in "Only Approved Investigators can be mentioned".

## Revisions
