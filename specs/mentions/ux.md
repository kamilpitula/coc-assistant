# UX: Mentions

Behavior: [spec.md](spec.md). Covers PBI-MEN-001 (this Scene's material: insert, show, Removed), PBI-MEN-002 (rest of the Campaign in the menu), PBI-MEN-003 (click), and PBI-MEN-004 (hover summary). Surfaces: the `keeper-notes-section` on the Scene page and on Run ([scenario-preparation ux](../scenario-preparation/ux.md) section 73, [scene-play ux](../scene-play/ux.md) section 25). Keeper-only throughout.

## 1. Decision

Option A (grouped menu and inline chips) plus Option C's "Mention" toolbar button, chosen 2026-11-29 after the prototype below. Alternatives considered:
- **Option B (flat ranked menu, "@name" text tokens):** not selected. In this theme the primary colour is near-black, so a Mention differed from body text only by "@" and a dotted underline, next to solid-underlined web links. The struck-through Removed name was harder to read.
- **Option C (type-first menu with counts):** not selected, except its toolbar button. Browsing by type costs keystrokes when the Keeper knows the name, and it needs a custom nested menu inside Lexical's single-level typeahead.

Design record: [docs/mentions/issues/01-mention-this-scenes-material.design.md](../../docs/mentions/issues/01-mention-this-scenes-material.design.md).

MEN-002 (2026-11-29): Option C of the MEN-002 pass, a search-gated "Rest of the Campaign" group laid out like This Scene. Not selected: A (the Rest group shown on a bare "@", a long unfiltered list) and B (flat Handouts with the owner in the detail line, which contradicts grouping by owner). No prototype. Design record: [docs/mentions/issues/02-mention-anything-in-the-campaign.design.md](../../docs/mentions/issues/02-mention-anything-in-the-campaign.design.md).

## 2. Prototype validation

- **Question:** how should the "@" menu be grouped, and how should a Mention and a Removed Mention look in Keeper notes?
- **Branch:** UI. Throwaway branch `prototype/men-001-mentions` (commit 8994024), never merged: `?variant=a|b|c` on the Scene page, and the Storybook stories "Prototype/MEN-001 Mentions" (A, B, C, all side by side, and 320px).
- **Verdict:** Option A plus C's "Mention" toolbar button. The CONTEXT.md _Avoid_ wording for Mention is scoped so it does not rename Non-Player Entity link or Item link.
- **Date:** 2026-11-29. **Deciding human:** the project owner.

## 3. Terms

Mention (root [CONTEXT.md](../../CONTEXT.md)). UI copy uses "mention" as a verb and never "tag" or "link" for a Mention.

## 4. Inserting a Mention (MEN-001; MEN-002 adds a group)

### 4.1 Entry points

- **"@":** typing "@" in the Scene Keeper notes editor at the start of a block or after a space or "(". An "@" inside a word (an email address) does nothing. Nothing opens inside a web link.
- **Toolbar button "Mention"** (`AtSign` icon, `sr-only` name "Mention"):
  - It is a fourth group after Link, inside the Formatting toolbar's single tab stop and Arrow-key order. It is a plain button without `aria-pressed`.
  - It inserts "@" at the caret, with a leading space when the character before the caret is not a space, and the menu opens. With text selected, the caret first moves to the end of the selection.
  - Inside a web link it is `aria-disabled` with the accessible name "Mention (not available in a link)".
- **Scene create form:** its Keeper notes editor has neither, because the Scene has no material yet.

### 4.2 Menu (`mention-menu`)

```
THIS SCENE
Investigators
  [icon] Harvey Walters          Investigator present
Non-Player Entities
  [icon] Mr. Knott               Human NPC
  [icon] Ghoul                   Mythos Creature
Items
  [icon] Walter Corbitt's diary  Item, held by Harvey Walters
Handouts
  [icon] The front door          Handout of this Scene
  [icon] Diary page              Handout of Walter Corbitt's diary
REST OF THE CAMPAIGN             (MEN-002; only after 1+ typed character)
Investigators
  [icon] Lucy Ward               Approved Investigator
Non-Player Entities / Items      (as above)
Handouts of The Cellar (Haunting)
  [icon] Coroner's report        Handout of The Cellar (Haunting)
Handouts of Walter's ring
  [icon] Engraving               Handout of Walter's ring
```

- **Placement:**
  - A popover under the caret that flips above when there is no room.
  - 20rem wide, at most calc(100vw - 2rem); at most 20rem tall, then it scrolls.
  - At 320px it spans the editor's width.
- **Structure:**
  - A group heading ("This Scene", later "Rest of the Campaign").
  - Then type subheadings in a fixed order: Investigators, Non-Player Entities, Items, Handouts.
  - Rows within a subheading are sorted by name.
  - Under "Rest of the Campaign" (MEN-002): Investigators, Non-Player Entities, Items, then one "Handouts of {owner}" subheading per owner. Scene owners come first, sorted by Scene title, then Item owners, sorted by Item name.
  - A Scene title shared by two or more Scene owners in the list gets " ({Scenario title})", as in "Handouts of The Cellar (Haunting)".
- **Search gate (MEN-002):**
  - On a bare "@" (including from the toolbar button) only This Scene shows, followed by the muted, non-selectable row "Type to search the rest of the Campaign.". That row is left out when the targets are loaded and Rest would have no rows.
  - From the first typed character, Rest shows, filtered by the same rule as This Scene.
  - A Rest subheading with no matching rows is hidden; when nothing in Rest matches, the Rest heading is hidden too.
- **Rows:** an `aria-hidden` type icon, the name, and a muted detail line. Rows are at least 40px tall.
  - Icons: Investigator `UserRound`, Human NPC `VenetianMask`, Mythos Creature `Skull`, Item `Package`, Handout `FileText`.
  - Detail lines:
    - Investigator: "Investigator present", or "Approved Investigator" while the Scene is Prepared. Under Rest: "Approved Investigator".
    - Human NPC or Mythos Creature: the type.
    - Item: "Item", plus ", held by {name}" when held.
    - Handout: "Handout of this Scene" or "Handout of {Item name}". Under Rest: "Handout of {owner}", so the owner is in the row's own accessible name.
- **One row per target:** a profile linked twice appears once. A target listed under This Scene never appears again under Rest of the Campaign: on a Prepared Scene, Rest has no Investigators; on an Active or Finished Scene, Rest lists the Approved Investigators who are not present.
- **Filter:** the text after "@" filters the rows.
  - It holds up to 40 characters and may contain spaces and punctuation.
  - It matches case-insensitively anywhere in the name.
  - Two spaces in a row or a new line close the menu.
- **Keys:**
  - ArrowDown and ArrowUp move through This Scene and then Rest, and wrap; the first row starts highlighted.
  - Enter or Tab inserts.
  - Escape closes the menu and leaves "@text" as plain text. The menu does not reopen until a new "@" is typed.
  - A pointer click or tap on a row inserts.
  - Focus stays in the editor throughout.
- **States:**
  - Bare "@", This Scene empty, Rest not empty or not loaded yet: "Nothing in this Scene to mention yet." plus the hint row.
  - Bare "@", everything empty and loaded: "Nothing to mention yet."
  - Typed, This Scene has no match but Rest does: "No matches in this Scene." under This Scene.
  - Typed, no match anywhere: "No matches." (once).
  - Loading: the Investigators subheading of This Scene holds the non-selectable row "Loading Investigators..."; when typed, the Rest heading holds "Loading the rest of the Campaign...".
  - Failed: "Couldn't load Investigators." and, when typed, "Couldn't load the rest of the Campaign."; This Scene's other groups still work.
  - No retry control (focus stays in the editor); the list loads again the next time the editor opens.
- **Insert:** "@text" is replaced by the Mention chip and one space, and the caret goes after the space. Autosave follows [scenario-preparation ux](../scenario-preparation/ux.md) section 73.2.

## 5. How a Mention looks (MEN-001)

- **Chip (`mention-chip`), the same in the editor and in reading:**
  - An inline span with a rounded 1px border and a muted background, normal weight, the `aria-hidden` type icon, then the name.
  - It wraps across lines (`box-decoration-break: clone`).
  - Web links keep their solid underline, so the two never look alike.
- **Name shown:**
  - The resolved current name, when the Scene read has one.
  - "Removed: {lastKnownName}", when the target resolves to null.
  - The stored lastKnownName, when the read has no entry yet (a Mention just inserted, or notes from a conflict reload).
- **Removed chip:**
  - A dashed border, muted text, and an `aria-hidden` CircleSlash icon instead of the type icon, with the text "Removed: Mr. Knott".
  - Never a link and never focusable.
- **In the editor:**
  - A chip is atomic: the caret cannot enter it, and Backspace or Delete removes it whole.
  - It has no hover, focus, or click behavior; those exist only in the reading state.
- **On opening the editor:**
  - Mentions whose target still exists take the current name as lastKnownName.
  - This is not a change and saves nothing by itself; it is saved with the Keeper's next edit.
- **Copy and paste:**
  - Into other Scene Keeper notes, a pasted Mention stays a Mention.
  - Into any other rich-text field, it becomes plain text with the shown name.

## 6. Click (MEN-003)

- **Element:** in the reading state, a live chip is an `a` whose href is the target's page ([spec.md](spec.md), Click), so Ctrl, Cmd, and middle click open a new tab.
- **Plain click or Enter:** follows spec Click.
  - On the Keeper's Active Scene page: the side panel when one fits.
  - Anywhere else: the target's page.
- **Look:** pointer cursor, a 2px focus ring, and an underline on the name on hover.
- **Refinements (MEN-003, [design record](../../docs/mentions/issues/03-open-a-mention.design.md)):**
  - **Only a plain click opens a panel:** a primary click with no modifier, or Enter. Ctrl, Cmd, Shift, Alt, and middle click are left to the browser, so the href (always the page) opens.
  - **Origin:** on the Active Scene, the href carries `?from=active-scene` when the page accepts an origin ([navigation ux](../navigation/ux.md) section 4): the Human NPC, Mythos Creature, Item, and Scene Handout pages. The Investigator and Item Handout pages get no `from`.
  - **Not resolved yet:** a chip the Scene read has no entry for yet (a Mention just inserted) is not a link until the read resolves it.
  - **Semantics:** a link with the shown name as its accessible name and no `aria-haspopup`. Closing a panel opened from a chip returns focus to the chip.
  - **The Scene page:** Mentions open their page there, even though that page hosts some panels.

## 7. Hover summary (MEN-004)

MEN-004 (2026-11-30): Option A of the MEN-004 pass, one uniform definition list. Not selected: B (a status line, then a stat strip; unlabelled facts in sentences) and C (two sections, "In this Scene" and "About"; the tallest card, and the split blurs for the Item holder). No prototype. Design record: [docs/mentions/issues/04-mention-hover-summaries.design.md](../../docs/mentions/issues/04-mention-hover-summaries.design.md).

### 7.1 Where

- Only on a live chip in the reading state: a chip that is a link (section 6).
- A Removed chip, an unresolved chip, a chip without a page, and every chip in the editor get no card and fetch nothing.

### 7.2 Opening and closing

- **Pointer hover:** opens after 300ms; closes 200ms after the pointer leaves both the chip and the card, which is hoverable (WCAG 1.4.13).
- **Keyboard focus (`:focus-visible`):** opens at once. A mouse click or a tap that moves focus does not open it at once.
- **Closes:** on blur, at once, and on Escape. Escape neither navigates nor opens a panel.
- **Enter on a focused chip:** unchanged (section 6): the side panel or the page opens, and the card closes as focus moves.
- **Touch:** a tap with a touch pointer opens the Popover (7.5) and never navigates or opens a side panel by itself. The hover card never opens from touch.

### 7.3 Card

- A Radix HoverCard (`ui/hover-card`), 18rem wide, at most calc(100vw - 2rem), below the chip and flipping above when there is no room.
- **Header:** the `aria-hidden` type icon (section 4.2 icons) and the shown name in semibold.
- **Body:** a `dl` grid with muted `dt` and normal `dd`, as on the Character Sheet.
- Text only: nothing inside is focusable, and it has no links.
- **Loading:** three Skeleton lines in place of the `dl`.
- **Failure** (including a target deleted after the notes resolved): "Couldn't load this summary."
- **Missing value:** an `aria-hidden` em dash and sr-only "not set".
- **Description:**
  - Plain text with rich-text formatting and links dropped, paragraphs on new lines, clamped to 3 lines.
  - Its row is left out when the description is empty.
- No open or close animation under `prefers-reduced-motion`.

### 7.4 Rows by type, in this order

| Type | dt | dd |
|---|---|---|
| Investigator | Player | The Player's name, or "Unknown Player" |
| | Occupation | The Occupation name, else the custom Occupation name, else not set |
| | HP / MP / Luck | The Character Sheet's single value ([game rules](../../docs/game-rules/coc7_character_creation_and_development_rules.md) sections 5.3-5.5; see 7.8) |
| | SAN | "{current} of {maximum}" (game rules section 5.2) |
| | This Scene | "Present" or "Not present"; no row while the Scene is Prepared |
| Human NPC | Age | The age |
| | Player-facing name | The first link's Player-facing name, only when this Scene links it |
| | Description | The short description |
| Mythos Creature | Creature Kind | The Creature Kind |
| | Player-facing name | As for a Human NPC |
| | Description | The description and sensory cues |
| Item | Held by | The holder's name, or "No one" |
| | Played | "Part of a Scene that has been played" or "Not yet"; never "in play" |
| | Description | The Player-facing description |
| Handout | Kind | Read-aloud / Text / Image / Document / Map |
| | Visibility | Player-facing / Keeper-facing |
| | Handout of | "This Scene", the owning Scene's title, or the owning Item's name |
| | Reveals | "Revealed to {n} of {m} present" (below) |

**Reveals row:** shown only when all of these hold:
- the Handout is Player-facing;
- it belongs to this Scene or to an Item this Scene links;
- this Scene (the one whose Keeper notes hold the Mention) is Active or Finished.

{n} counts the Investigators present in this Scene whom any Reveal of the Handout in this Scene reached; {m} is the number of Investigators present. Zero reads "Revealed to 0 of {m} present".

### 7.5 Touch Popover

- A Radix Popover (`ui/popover`) with the same header and `dl`, then the link "Open {name}".
- The link goes to the target's page, with the chip's href (section 6). It never opens a side panel.
- A tap outside or Escape closes the Popover, and focus returns to the chip.
- "Open {name}" is at least 24 by 24 CSS px.

### 7.6 Screen readers

- While the card is open and loaded, the chip link's `aria-describedby` points at a visually hidden span beside the link (outside it), reading "{dt}: {dd}." for each row, with "not set" for a missing value. The link's accessible name stays the shown name.
- While loading or after a failure, there is no description.
- Radix documents HoverCard as meant for sighted users. This behavior does not depend on what Radix exposes.

### 7.7 Storybook

- **`mention-chip`:**
  - the card open for every target type (with a stub summary);
  - loading, failure, and the touch Popover;
  - Removed with no card.
- **`mention-summary`:**
  - every type with full data, and with null values;
  - an Investigator in a Prepared and in an Active Scene;
  - a Handout with and without the Reveals row;
  - 320px.

### 7.8 Game-rule gap

The rules track current and maximum Hit Points and Magic Points separately (game rules sections 5.3, 5.4, and 13), but the app's Character Sheet holds one value each. The summary shows that value; separate tracking is a backlog follow-up.

## 8. Content

| Key | Copy |
|---|---|
| Toolbar button | Mention (icon only; `sr-only` name) |
| Editing hint | Only you can read these. Changes save as you type. Type @ or select Mention to mention people and material. |
| Menu groups | This Scene / Rest of the Campaign |
| Menu subheadings | Investigators / Non-Player Entities / Items / Handouts / Handouts of {owner} |
| Row details | Investigator present / Approved Investigator / Human NPC / Mythos Creature / Item / Item, held by {name} / Handout of this Scene / Handout of {Item} / Handout of {owner} |
| Menu states | Nothing in this Scene to mention yet. / Nothing to mention yet. / No matches in this Scene. / No matches. / Type to search the rest of the Campaign. / Loading Investigators... / Couldn't load Investigators. / Loading the rest of the Campaign... / Couldn't load the rest of the Campaign. |
| Live region | {n} suggestions / No matches |
| Removed | Removed: {lastKnownName} |
| Summary failure | Couldn't load this summary. |
| Summary labels | Player / Occupation / HP / MP / SAN / Luck / This Scene / Age / Creature Kind / Player-facing name / Description / Held by / Played / Kind / Visibility / Handout of / Reveals |
| Summary values | Unknown Player / Present / Not present / No one / Part of a Scene that has been played / Not yet / This Scene / {current} of {maximum} / Revealed to {n} of {m} present / not set (sr-only) |
| Touch link | Open {name} |

## 9. Component mapping

| Element | Component |
|---|---|
| Menu | New `mention-menu`, rendered through Lexical `LexicalTypeaheadMenuPlugin` (no shadcn combobox exists) |
| Chip | New `mention-chip` (not `Badge`, which is `inline-flex` and cannot wrap) |
| Node | New Lexical `MentionNode` (DecoratorNode), registered only for the Scene Keeper notes rich-text profile |
| Toolbar button | Existing `rich-text-toolbar`, one optional button |
| Hover card and touch popover | New `ui/hover-card` and `ui/popover` (Radix), MEN-004 |
| Icons | lucide-react, already used |

## 10. Storybook

- **`mention-chip`:** every type, Removed, and a long wrapping name.
- **`mention-menu`:** grouped, filtered, empty, no match, Investigators loading, Investigators failed, and 320px. MEN-002: bare "@" with the hint, typed with Rest, Rest loading, Rest failed, an ambiguous Scene owner, and Rest at 320px.
- **`rich-text-toolbar`:** with Mention.
- **`keeper-notes-section`:** reading and editing with Mentions.

## 11. UX acceptance criteria

- **MEN-UX-1 (001)** Typing "@" at a word start in Scene Keeper notes opens the menu with this Scene's material under "This Scene", subheaded Investigators, Non-Player Entities, Items, and Handouts. An "@" inside a word or inside a web link opens nothing.
- **MEN-UX-2 (001, amended 002)** A Prepared Scene offers its Campaign's Approved Investigators under This Scene. An Active or Finished Scene offers its Investigators present under This Scene and, once the Keeper types, the other Approved Investigators under Rest of the Campaign. A Submitted Investigator is never offered.
- **MEN-UX-3 (001)** Typing after "@" filters case-insensitively anywhere in the name. "@kno" offers "Mr. Knott".
- **MEN-UX-4 (001)** Enter, Tab, or a tap inserts a chip with the name and a following space. Escape closes the menu and leaves the typed text.
- **MEN-UX-5 (001)** The toolbar button Mention inserts "@" and opens the menu. In a web link it is unavailable.
- **MEN-UX-6 (001)** After saving and reloading, the chip shows the target's current name. A renamed target shows its new name.
- **MEN-UX-7 (001)** A deleted target, or one outside this Campaign, shows "Removed: {last known name}" in a dashed chip that is not a link.
- **MEN-UX-8 (001)** A save is never refused because a target was deleted. The status reaches "All changes saved".
- **MEN-UX-9 (001)** Backspace after a chip removes it whole.
- **MEN-UX-10 (002)** With at least one typed character, "Rest of the Campaign" follows "This Scene" with the subheadings Investigators, Non-Player Entities, Items, then "Handouts of {owner}": Scene owners before Item owners, each sorted by name. An ambiguous Scene title shows "({Scenario title})".
- **MEN-UX-11 (003)** Click and modifier click behave as spec Click. A Removed chip is not a link.
- **MEN-UX-12 (004)** Hover or focus shows the summary for the target type, and Escape closes it. On touch, a tap shows it with "Open {name}".
- **MEN-UX-13 (002)** A bare "@" shows only This Scene, plus "Type to search the rest of the Campaign.".
- **MEN-UX-14 (002)** No target appears in both This Scene and Rest of the Campaign.
- **MEN-UX-15 (002)** While the Campaign list loads or after it fails, This Scene's Non-Player Entities, Items, and Handouts can still be chosen, and the Investigators and Rest areas show the loading or failed row.
- **MEN-UX-16 (004)** Each target type shows the rows of section 7.4 in that order. A missing value shows "not set"; an empty description has no row.
- **MEN-UX-17 (004)** Hover opens the card after 300ms and keyboard focus at once; a mouse click does not open it at once. Escape and blur close it, and Escape neither navigates nor opens a panel. Enter still behaves as MEN-UX-11.
- **MEN-UX-18 (004)** A tap opens the Popover without navigating or opening a panel. "Open {name}" opens the target's page.
- **MEN-UX-19 (004)** On an Active or Finished Scene, a Player-facing Handout of this Scene or of a linked Item shows "Revealed to {n} of {m} present"; otherwise there is no Reveals row.
- **MEN-UX-20 (004)** Removed, unresolved, and editor chips show no card and fetch nothing.

## 12. Accessibility acceptance criteria

- **MEN-A11Y-1** Focus stays in the editor while the menu is open. The editor has `aria-controls`, `aria-expanded`, and `aria-activedescendant` pointing at the highlighted `option` of a `listbox` named "Mention suggestions". Headings are presentational group labels (4.1.2). Each subheading group's `aria-label` carries its group, as in "This Scene: Items" and "Rest of the Campaign: Items" (MEN-002).
- **MEN-A11Y-2** The highlighted row shows a background and a 4px left rule, not colour alone (1.4.1, 2.4.7).
- **MEN-A11Y-3** Rows and the Mention button are at least 24 by 24 CSS px (40 used) (2.5.8).
- **MEN-A11Y-4** A polite live region announces "{n} suggestions" or "No matches" as the filter changes, counting the rows of both groups (4.1.3).
- **MEN-A11Y-5** The menu conveys type in text, not only by icon. Chip icons are `aria-hidden`. Removed is conveyed by the text "Removed:" (1.1.1, 1.4.1).
- **MEN-A11Y-6** Chip text and Removed text are at least 4.5:1. The chip border is decorative (1.4.3, 1.4.11).
- **MEN-A11Y-7** At 320px and 200% zoom the menu fits and chips wrap, without horizontal scrolling (1.4.10).
- **MEN-A11Y-8 (003)** A live chip is a link whose accessible name is the shown name, with a visible focus ring (2.4.4, 2.4.7).
- **MEN-A11Y-9 (004)** The summary meets 1.4.13: dismissible with Escape, hoverable, and persistent. Its facts reach screen readers on focus and are never the only route to information that is not also on the target's page.
- **MEN-A11Y-10 (004)** Once loaded, focus announces the facts through `aria-describedby`. The link's accessible name stays the shown name, and the card holds nothing focusable (4.1.2, 1.4.13).
- **MEN-A11Y-11 (004)** The touch Popover closes on Escape or a tap outside and returns focus to the chip. "Open {name}" is at least 24 by 24 CSS px (2.4.3, 2.5.8).
- **MEN-A11Y-12 (004)** The card fits at 320px and 200% zoom without horizontal scrolling and does not animate under reduced motion (1.4.10, 2.3.3).

## 13. Open decisions and research gaps

- **MEN-004 (closed):** Radix HoverCard's screen-reader exposure is not relied on: the chip's `aria-describedby` copy carries the facts, and focus opening is controlled by the chip (section 7.6; [MEN-004 design record](../../docs/mentions/issues/04-mention-hover-summaries.design.md)).
- **MEN-003 (closed):** the resolution entry carries `ownerScenarioId` for a Scene-owned Handout ([MEN-003 design record](../../docs/mentions/issues/03-open-a-mention.design.md), D1).
- **Research gap:** whether Keepers want "@" to search the whole Campaign first during play. MEN-002 ranks this Scene first, by spec, and gates Rest behind the first typed character; revisit if Keepers ask to browse the whole Campaign on a bare "@".
