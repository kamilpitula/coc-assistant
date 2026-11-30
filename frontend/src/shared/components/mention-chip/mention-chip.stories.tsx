import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ComponentType } from 'react'

import { MentionChipBody } from '@/shared/components/mention-chip/mention-chip'
import { MentionNamesProvider } from '@/shared/components/mention-chip/mention-names-provider'
import { MentionOpeningProvider } from '@/shared/components/mention-chip/mention-opening-provider'
import { MentionSummaryProvider } from '@/shared/components/mention-chip/mention-summary-provider'
import { MentionSummaryFacts, type MentionSummaryStatus } from '@/shared/components/mention-chip/mention-summary-facts'
import type { SummaryFact } from '@/shared/components/mention-chip/mentionSummaryText'
import type { MentionTargetType } from '@/shared/components/mention-menu/mention-candidate'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/shared/components/ui/hover-card'
import { Popover, PopoverContent } from '@/shared/components/ui/popover'
import { StoryProviders } from '@/shared/storybook/storyProviders'

import { MentionChip } from './mention-chip'

// specs/mentions/ux.md sections 5 and 10: every Mention type, Removed, and a long wrapping name. With a Mention
// opening (section 6) a live chip is a link to its target's page; without one (and always in the editor) it is a span.
const meta = {
  title: 'Shared/MentionChip',
  component: MentionChip,
  decorators: [
    (Story) => (
      <StoryProviders>
        <MentionNamesProvider
          mentions={[
            { targetType: 'Investigator', targetId: 'harvey', ownerType: null, ownerId: null, ownerScenarioId: null, name: 'Harvey Walters', revealedToPresentCount: null },
            { targetType: 'HumanNpc', targetId: 'knott', ownerType: null, ownerId: null, ownerScenarioId: null, name: 'Mr. Knott', revealedToPresentCount: null },
            { targetType: 'MythosCreature', targetId: 'ghoul', ownerType: null, ownerId: null, ownerScenarioId: null, name: 'Ghoul', revealedToPresentCount: null },
            { targetType: 'Item', targetId: 'diary', ownerType: null, ownerId: null, ownerScenarioId: null, name: "Walter Corbitt's diary", revealedToPresentCount: null },
            { targetType: 'Handout', targetId: 'door', ownerType: 'Scene', ownerId: 'scene-1', ownerScenarioId: 'scenario-1', name: 'The front door', revealedToPresentCount: 2 },
            { targetType: 'HumanNpc', targetId: 'gone', ownerType: null, ownerId: null, ownerScenarioId: null, name: null, revealedToPresentCount: null },
          ]}
        >
          <p className="max-w-xs text-sm">
            <Story />
          </p>
        </MentionNamesProvider>
      </StoryProviders>
    ),
  ],
} satisfies Meta<typeof MentionChip>

export default meta
type Story = StoryObj<typeof meta>

export const Investigator: Story = { args: { targetType: 'Investigator', targetId: 'harvey', lastKnownName: 'Harvey Walters' } }

export const HumanNpc: Story = { args: { targetType: 'HumanNpc', targetId: 'knott', lastKnownName: 'Mr. Knott' } }

export const MythosCreature: Story = { args: { targetType: 'MythosCreature', targetId: 'ghoul', lastKnownName: 'Ghoul' } }

export const Item: Story = { args: { targetType: 'Item', targetId: 'diary', lastKnownName: "Walter Corbitt's diary" } }

export const Handout: Story = { args: { targetType: 'Handout', targetId: 'door', lastKnownName: 'The front door' } }

export const Removed: Story = { args: { targetType: 'HumanNpc', targetId: 'gone', lastKnownName: 'Mr. Knott' } }

export const LongWrappingName: Story = {
  args: {
    targetType: 'Item',
    targetId: 'diary',
    lastKnownName: "Walter Corbitt's very long diary name that wraps across lines in the Keeper notes",
  },
}

const pageOpening = {
  decorators: [
    (Story: ComponentType) => (
      <MentionOpeningProvider opening={{ campaignId: 'story-campaign' }}>
        <Story />
      </MentionOpeningProvider>
    ),
  ],
} satisfies Partial<Story>

export const LiveLink: Story = {
  args: { targetType: 'HumanNpc', targetId: 'knott', lastKnownName: 'Mr. Knott' },
  ...pageOpening,
}

export const LiveLinkOnActiveScene: Story = {
  args: { targetType: 'Item', targetId: 'diary', lastKnownName: "Walter Corbitt's diary" },
  decorators: [
    (Story: ComponentType) => (
      <MentionOpeningProvider
        opening={{
          campaignId: 'story-campaign',
          from: 'active-scene',
          panelOf: () => ({ type: 'item', itemId: 'diary' }),
          openPanel: () => undefined,
        }}
      >
        <Story />
      </MentionOpeningProvider>
    ),
  ],
}

export const NotYetResolved: Story = {
  args: { targetType: 'Item', targetId: 'stranger', lastKnownName: 'A stranger' },
  ...pageOpening,
}

export const LongWrappingLink: Story = {
  args: {
    targetType: 'Item',
    targetId: 'diary',
    lastKnownName: "Walter Corbitt's very long diary name that wraps across lines in the Keeper notes",
  },
  ...pageOpening,
}

// The summary card open for every target type with a stub summary, the loading and failure states, the touch Popover,
// and a Removed chip with no card (specs/mentions/ux.md section 7.7).
function OpenCardStory({ targetType, title, facts, status }: { targetType: MentionTargetType; title: string; facts: SummaryFact[]; status: MentionSummaryStatus }) {
  return (
    <HoverCard open>
      <HoverCardTrigger asChild>
        <span className="inline-block">
          <MentionChipBody removed={false} targetType={targetType} shownName={title} />
        </span>
      </HoverCardTrigger>
      <HoverCardContent className="w-72 max-w-[calc(100vw-2rem)]">
        <MentionSummaryFacts targetType={targetType} title={title} facts={facts} status={status} />
      </HoverCardContent>
    </HoverCard>
  )
}

export const SummaryCardInvestigator: Story = {
  args: { targetType: 'Investigator', targetId: 'harvey', lastKnownName: 'Harvey Walters' },
  render: () => (
    <OpenCardStory
      targetType="Investigator"
      title="Harvey Walters"
      status="ready"
      facts={[
        { label: 'Player', value: 'Harvey Walters' },
        { label: 'Occupation', value: 'Doctor of Medicine' },
        { label: 'HP', value: '12' },
        { label: 'MP', value: '12' },
        { label: 'Luck', value: '65' },
        { label: 'SAN', value: '55 of 99' },
        { label: 'This Scene', value: 'Present' },
      ]}
    />
  ),
}

export const SummaryCardHumanNpc: Story = {
  args: { targetType: 'HumanNpc', targetId: 'knott', lastKnownName: 'Mr. Knott' },
  render: () => (
    <OpenCardStory
      targetType="HumanNpc"
      title="Mr. Knott"
      status="ready"
      facts={[
        { label: 'Age', value: '62' },
        { label: 'Player-facing name', value: 'The landlord' },
        { label: 'Description', value: 'The landlord, all smiles, and always ready with a story about the house.', clamp: true },
      ]}
    />
  ),
}

export const SummaryCardMythosCreature: Story = {
  args: { targetType: 'MythosCreature', targetId: 'ghoul', lastKnownName: 'Ghoul' },
  render: () => (
    <OpenCardStory
      targetType="MythosCreature"
      title="Ghoul"
      status="ready"
      facts={[
        { label: 'Creature Kind', value: 'Mythos' },
        { label: 'Description', value: 'A hunched figure with hooves, smelling of turned earth.', clamp: true },
      ]}
    />
  ),
}

export const SummaryCardItem: Story = {
  args: { targetType: 'Item', targetId: 'diary', lastKnownName: "Walter Corbitt's diary" },
  render: () => (
    <OpenCardStory
      targetType="Item"
      title="Walter Corbitt's diary"
      status="ready"
      facts={[
        { label: 'Held by', value: 'Harvey Walters' },
        { label: 'Played', value: 'Part of a Scene that has been played' },
        { label: 'Description', value: 'A leather diary, worn with age, its lock broken long ago.', clamp: true },
      ]}
    />
  ),
}

export const SummaryCardHandout: Story = {
  args: { targetType: 'Handout', targetId: 'door', lastKnownName: 'The front door' },
  render: () => (
    <OpenCardStory
      targetType="Handout"
      title="Diary page"
      status="ready"
      facts={[
        { label: 'Kind', value: 'Read-aloud' },
        { label: 'Visibility', value: 'Player-facing' },
        { label: 'Handout of', value: 'This Scene' },
        { label: 'Reveals', value: 'Revealed to 2 of 3 present' },
      ]}
    />
  ),
}

export const SummaryCardLoading: Story = {
  args: { targetType: 'Item', targetId: 'diary', lastKnownName: "Walter Corbitt's diary" },
  render: () => <OpenCardStory targetType="Item" title="Walter Corbitt's diary" status="loading" facts={[]} />,
}

export const SummaryCardFailure: Story = {
  args: { targetType: 'Item', targetId: 'diary', lastKnownName: "Walter Corbitt's diary" },
  render: () => <OpenCardStory targetType="Item" title="Walter Corbitt's diary" status="error" facts={[]} />,
}

export const TouchPopoverOpen: Story = {
  args: { targetType: 'Item', targetId: 'diary', lastKnownName: "Walter Corbitt's diary" },
  render: () => (
    <Popover open>
      <PopoverContent className="max-w-[calc(100vw-2rem)]">
        <MentionSummaryFacts
          targetType="Item"
          title="Walter Corbitt's diary"
          status="ready"
          facts={[
            { label: 'Held by', value: 'Harvey Walters' },
            { label: 'Played', value: 'Part of a Scene that has been played' },
          ]}
        />
        <a href="/campaigns/story-campaign/items/diary" className="mt-2 inline-flex min-h-6 min-w-6 items-center text-sm underline underline-offset-4">
          Open Walter Corbitt&apos;s diary
        </a>
      </PopoverContent>
    </Popover>
  ),
}

export const RemovedShowsNoCard: Story = {
  args: { targetType: 'HumanNpc', targetId: 'gone', lastKnownName: 'Mr. Knott' },
  decorators: [
    (Story: ComponentType) => (
      <MentionOpeningProvider opening={{ campaignId: 'story-campaign' }}>
        <MentionSummaryProvider summary={{ render: () => null }}>
          <Story />
        </MentionSummaryProvider>
      </MentionOpeningProvider>
    ),
  ],
}
