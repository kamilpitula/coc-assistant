import type { Meta, StoryObj } from '@storybook/react-vite'
import { userEvent, within } from 'storybook/test'

import type { MentionCandidate } from '@/shared/components/mention-menu/mention-candidate'
import { MentionMenu } from '@/shared/components/mention-menu/mention-menu'
import type { MentionTargetsState } from '@/shared/components/mention-menu/mention-menu-notices'
import { RichTextEditor } from '@/shared/components/rich-text-editor/rich-text-editor'

// specs/mentions/ux.md section 10: grouped, filtered, empty, no match, Investigators loading, Investigators failed, and
// 320px; MEN-002: bare "@" with the hint, typed with Rest, Rest loading, Rest failed, an ambiguous Scene owner, and
// Rest at 320px.

const sceneCandidates: MentionCandidate[] = [
  { key: 'Investigator:harvey', targetType: 'Investigator', targetId: 'harvey', name: 'Harvey Walters', detail: 'Investigator present', ownerType: null, ownerId: null, group: 'scene', subheading: 'Investigators' },
  { key: 'HumanNpc:n1', targetType: 'HumanNpc', targetId: 'n1', name: 'Mr. Knott', detail: 'Human NPC', ownerType: null, ownerId: null, group: 'scene', subheading: 'Non-Player Entities' },
  { key: 'MythosCreature:g1', targetType: 'MythosCreature', targetId: 'g1', name: 'Ghoul', detail: 'Mythos Creature', ownerType: null, ownerId: null, group: 'scene', subheading: 'Non-Player Entities' },
  { key: 'Item:k1', targetType: 'Item', targetId: 'k1', name: "Walter Corbitt's diary", detail: 'Item, held by Harvey Walters', ownerType: null, ownerId: null, group: 'scene', subheading: 'Items' },
  { key: 'Handout:h1', targetType: 'Handout', targetId: 'h1', name: 'The front door', detail: 'Handout of this Scene', ownerType: 'Scene', ownerId: 's1', group: 'scene', subheading: 'Handouts' },
  { key: 'Handout:h9', targetType: 'Handout', targetId: 'h9', name: 'Diary page', detail: "Handout of Walter Corbitt's diary", ownerType: 'Item', ownerId: 'k1', group: 'scene', subheading: 'Handouts' },
]

const campaignCandidates: MentionCandidate[] = [
  { key: 'Investigator:lucy', targetType: 'Investigator', targetId: 'lucy', name: 'Lucy Ward', detail: 'Approved Investigator', ownerType: null, ownerId: null, group: 'campaign', subheading: 'Investigators' },
  { key: 'Item:k2', targetType: 'Item', targetId: 'k2', name: "Walter's ring", detail: 'Item', ownerType: null, ownerId: null, group: 'campaign', subheading: 'Items' },
  { key: 'Handout:h2', targetType: 'Handout', targetId: 'h2', name: 'Engraving', detail: "Handout of Walter's ring", ownerType: 'Item', ownerId: 'k2', group: 'campaign', subheading: "Handouts of Walter's ring" },
]

const candidates: MentionCandidate[] = [...sceneCandidates, ...campaignCandidates]

const ambiguousCandidates: MentionCandidate[] = [
  { key: 'Handout:h1', targetType: 'Handout', targetId: 'h1', name: 'Ledger', detail: 'Handout of The Cellar (The Dunwich Horror)', ownerType: 'Scene', ownerId: 's1', group: 'campaign', subheading: 'Handouts of The Cellar (The Dunwich Horror)' },
  { key: 'Handout:h2', targetType: 'Handout', targetId: 'h2', name: "Coroner's report", detail: 'Handout of The Cellar (The Haunting)', ownerType: 'Scene', ownerId: 's2', group: 'campaign', subheading: 'Handouts of The Cellar (The Haunting)' },
  { key: 'Handout:h3', targetType: 'Handout', targetId: 'h3', name: 'Map', detail: 'Handout of The Attic', ownerType: 'Scene', ownerId: 's3', group: 'campaign', subheading: 'Handouts of The Attic' },
]

function MenuStory({ candidates: storyCandidates, targetsState }: { candidates: MentionCandidate[]; targetsState: MentionTargetsState }) {
  return (
    <div className="flex max-w-2xl flex-col gap-2">
      <span id="story-label" className="text-sm font-medium">
        Keeper notes (optional)
      </span>
      <RichTextEditor
        id="story-notes"
        labelledBy="story-label"
        initialValue={null}
        onChange={() => undefined}
        profile="sceneKeeperNotes"
        mentionMenu={<MentionMenu candidates={storyCandidates} targetsState={targetsState} />}
      />
    </div>
  )
}

const meta = {
  title: 'Shared/MentionMenu',
  component: MenuStory,
  args: { candidates, targetsState: 'ready' as MentionTargetsState },
} satisfies Meta<typeof MenuStory>

export default meta
type Story = StoryObj<typeof meta>

async function openMenu(canvasElement: HTMLElement, query: string) {
  const canvas = within(canvasElement)
  await userEvent.click(canvas.getByRole('textbox', { name: 'Keeper notes (optional)' }))
  await userEvent.keyboard(query)
}

export const Grouped: Story = {
  args: { candidates: sceneCandidates },
  play: ({ canvasElement }) => openMenu(canvasElement, '@'),
}

export const Filtered: Story = {
  play: ({ canvasElement }) => openMenu(canvasElement, '@kno'),
}

export const Empty: Story = {
  args: { candidates: [] },
  play: ({ canvasElement }) => openMenu(canvasElement, '@'),
}

export const NoMatch: Story = {
  play: ({ canvasElement }) => openMenu(canvasElement, '@zzz'),
}

export const InvestigatorsLoading: Story = {
  args: { targetsState: 'loading', candidates: sceneCandidates },
  play: ({ canvasElement }) => openMenu(canvasElement, '@'),
}

export const InvestigatorsFailed: Story = {
  args: { targetsState: 'failed', candidates: sceneCandidates },
  play: ({ canvasElement }) => openMenu(canvasElement, '@'),
}

/** At 320px the menu spans the editor's width. */
export const Narrow: Story = {
  render: (args) => (
    <div style={{ width: 320 }}>
      <MenuStory {...args} />
    </div>
  ),
  play: ({ canvasElement }) => openMenu(canvasElement, '@kno'),
}

/** A bare "@" shows only This Scene, with the hint to type for the rest of the Campaign. */
export const BareWithHint: Story = {
  play: ({ canvasElement }) => openMenu(canvasElement, '@'),
}

/** From the first typed character the rest of the Campaign follows This Scene. */
export const RestTyped: Story = {
  play: ({ canvasElement }) => openMenu(canvasElement, '@walter'),
}

export const RestLoading: Story = {
  args: { targetsState: 'loading', candidates: sceneCandidates },
  play: ({ canvasElement }) => openMenu(canvasElement, '@w'),
}

export const RestFailed: Story = {
  args: { targetsState: 'failed', candidates: sceneCandidates },
  play: ({ canvasElement }) => openMenu(canvasElement, '@w'),
}

/** A Scene title shared by two owners gains its Scenario title; a unique title does not. */
export const AmbiguousSceneOwner: Story = {
  args: { candidates: ambiguousCandidates },
  play: ({ canvasElement }) => openMenu(canvasElement, '@er'),
}

/** At 320px the menu with both groups spans the editor's width. */
export const RestNarrow: Story = {
  render: (args) => (
    <div style={{ width: 320 }}>
      <MenuStory {...args} />
    </div>
  ),
  play: ({ canvasElement }) => openMenu(canvasElement, '@w'),
}
