import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ComponentType } from 'react'

import { MentionNamesProvider } from '@/shared/components/mention-chip/mention-names-provider'
import { MentionOpeningProvider } from '@/shared/components/mention-chip/mention-opening-provider'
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
            { targetType: 'Investigator', targetId: 'harvey', ownerType: null, ownerId: null, ownerScenarioId: null, name: 'Harvey Walters' },
            { targetType: 'HumanNpc', targetId: 'knott', ownerType: null, ownerId: null, ownerScenarioId: null, name: 'Mr. Knott' },
            { targetType: 'MythosCreature', targetId: 'ghoul', ownerType: null, ownerId: null, ownerScenarioId: null, name: 'Ghoul' },
            { targetType: 'Item', targetId: 'diary', ownerType: null, ownerId: null, ownerScenarioId: null, name: "Walter Corbitt's diary" },
            { targetType: 'Handout', targetId: 'door', ownerType: 'Scene', ownerId: 'scene-1', ownerScenarioId: 'scenario-1', name: 'The front door' },
            { targetType: 'HumanNpc', targetId: 'gone', ownerType: null, ownerId: null, ownerScenarioId: null, name: null },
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
