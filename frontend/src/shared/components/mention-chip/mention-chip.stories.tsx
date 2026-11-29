import type { Meta, StoryObj } from '@storybook/react-vite'

import { MentionNamesProvider } from '@/shared/components/mention-chip/mention-names-provider'

import { MentionChip } from './mention-chip'

// specs/mentions/ux.md section 10: every Mention type, Removed, and a long wrapping name.
const meta = {
  title: 'Shared/MentionChip',
  component: MentionChip,
  decorators: [
    (Story) => (
      <MentionNamesProvider
        mentions={[
          { targetType: 'Investigator', targetId: 'harvey', ownerType: null, ownerId: null, name: 'Harvey Walters' },
          { targetType: 'HumanNpc', targetId: 'knott', ownerType: null, ownerId: null, name: 'Mr. Knott' },
          { targetType: 'MythosCreature', targetId: 'ghoul', ownerType: null, ownerId: null, name: 'Ghoul' },
          { targetType: 'Item', targetId: 'diary', ownerType: null, ownerId: null, name: "Walter Corbitt's diary" },
          { targetType: 'Handout', targetId: 'door', ownerType: 'Scene', ownerId: 'scene-1', name: 'The front door' },
          { targetType: 'HumanNpc', targetId: 'gone', ownerType: null, ownerId: null, name: null },
        ]}
      >
        <p className="max-w-xs text-sm">
          <Story />
        </p>
      </MentionNamesProvider>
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
