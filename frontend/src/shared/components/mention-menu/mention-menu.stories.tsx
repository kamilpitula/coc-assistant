import type { Meta, StoryObj } from '@storybook/react-vite'
import { userEvent, within } from 'storybook/test'

import type { MentionCandidate } from '@/shared/components/mention-menu/mention-candidate'
import { MentionMenu, type MentionInvestigatorsState } from '@/shared/components/mention-menu/mention-menu'
import { RichTextEditor } from '@/shared/components/rich-text-editor/rich-text-editor'

// specs/mentions/ux.md section 10: grouped, filtered, empty, no match, Investigators loading, Investigators failed, and 320px.

const candidates: MentionCandidate[] = [
  { key: 'Investigator:harvey', targetType: 'Investigator', targetId: 'harvey', name: 'Harvey Walters', detail: 'Investigator present', ownerType: null, ownerId: null },
  { key: 'HumanNpc:n1', targetType: 'HumanNpc', targetId: 'n1', name: 'Mr. Knott', detail: 'Human NPC', ownerType: null, ownerId: null },
  { key: 'MythosCreature:g1', targetType: 'MythosCreature', targetId: 'g1', name: 'Ghoul', detail: 'Mythos Creature', ownerType: null, ownerId: null },
  { key: 'Item:k1', targetType: 'Item', targetId: 'k1', name: "Walter Corbitt's diary", detail: 'Item, held by Harvey Walters', ownerType: null, ownerId: null },
  { key: 'Handout:h1', targetType: 'Handout', targetId: 'h1', name: 'The front door', detail: 'Handout of this Scene', ownerType: 'Scene', ownerId: 's1' },
  { key: 'Handout:h9', targetType: 'Handout', targetId: 'h9', name: 'Diary page', detail: "Handout of Walter Corbitt's diary", ownerType: 'Item', ownerId: 'k1' },
]

function MenuStory({ candidates: storyCandidates, investigatorsState }: { candidates: MentionCandidate[]; investigatorsState: MentionInvestigatorsState }) {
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
        mentionMenu={<MentionMenu candidates={storyCandidates} investigatorsState={investigatorsState} />}
      />
    </div>
  )
}

const meta = {
  title: 'Shared/MentionMenu',
  component: MenuStory,
  args: { candidates, investigatorsState: 'ready' as MentionInvestigatorsState },
} satisfies Meta<typeof MenuStory>

export default meta
type Story = StoryObj<typeof meta>

async function openMenu(canvasElement: HTMLElement, query: string) {
  const canvas = within(canvasElement)
  await userEvent.click(canvas.getByRole('textbox', { name: 'Keeper notes (optional)' }))
  await userEvent.keyboard(query)
}

export const Grouped: Story = {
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
  args: { investigatorsState: 'loading' },
  play: ({ canvasElement }) => openMenu(canvasElement, '@'),
}

export const InvestigatorsFailed: Story = {
  args: { investigatorsState: 'failed' },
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
