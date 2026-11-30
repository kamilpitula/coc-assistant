import type { Meta, StoryObj } from '@storybook/react-vite'
import type { QueryClient } from '@tanstack/react-query'

import { campaignQueryKeys } from '@/campaign-play/services/campaignApi'
import { MentionSummary, type MentionSummaryMaterial } from '@/scenario-preparation/components/mention-summary/mention-summary'
import { itemQueryKeys } from '@/scenario-preparation/services/itemApi'
import { mentionTargetQueryKeys } from '@/scenario-preparation/services/mentionTargetApi'
import { nonPlayerEntityQueryKeys } from '@/scenario-preparation/services/nonPlayerEntityApi'
import type { MentionNameEntry } from '@/shared/components/mention-chip/mention-names-context'
import { MentionNamesProvider } from '@/shared/components/mention-chip/mention-names-provider'
import type { MentionTarget } from '@/shared/components/mention-chip/mentionPage'
import { StoryProviders } from '@/shared/storybook/storyProviders'

// Mention summaries with seeded reads (specs/mentions/ux.md section 7.7): every target type with full data and with
// null values, an Investigator on a Prepared and on an Active Scene, a Handout with and without the Reveals row, and a
// narrow card. The queries resolve from the seeded cache, so no API is called.

const characterSheet = {
  occupation: { name: 'Doctor of Medicine', custom: null },
  derived: { hitPoints: 12, magicPoints: 12, luck: 65, sanity: { current: 55, maximum: 99 } },
}

const nullSheet = {
  occupation: null,
  derived: { hitPoints: null, magicPoints: null, luck: null, sanity: { current: null, maximum: null } },
}

function paragraph(text: string): unknown {
  return { type: 'paragraph', version: 1, children: [{ type: 'text', version: 1, text }] }
}

const diaryDescription = { root: { type: 'root', children: [paragraph('A leather diary, worn with age.')] } }

const targets = {
  investigators: [{ id: 'harvey', name: 'Harvey Walters' }],
  nonPlayerEntities: [],
  items: [],
  handouts: [
    { id: 'page', kind: 'ReadAloud', visibility: 'PlayerFacing', title: 'Diary page', owner: { type: 'Scene', id: 'scene-1', title: 'The Corbitt House', scenarioTitle: 'The Haunting' } },
    { id: 'unrevealed', kind: 'Text', visibility: 'PlayerFacing', title: 'A loose page', owner: { type: 'Item', id: 'diary', title: "Walter Corbitt's diary", scenarioTitle: null } },
  ],
}

const material: MentionSummaryMaterial = {
  campaignId: 'story-campaign',
  sceneId: 'scene-1',
  status: 'Active',
  investigatorsPresent: ['harvey', 'lucy', 'cy'],
  nonPlayerEntityLinks: [
    { id: 'link-1', nonPlayerEntity: { id: 'knott', type: 'HumanNpc', name: 'Mr. Knott' }, playerFacingName: 'The landlord', playerFacingDescription: null },
  ],
  itemLinks: [{ id: 'link-2', item: { id: 'diary', name: "Walter Corbitt's diary", holder: { investigatorId: 'harvey' }, handouts: [] } }],
  handouts: [
    { id: 'page', kind: 'ReadAloud', visibility: 'PlayerFacing', title: 'Diary page' },
    { id: 'unrevealed', kind: 'Text', visibility: 'PlayerFacing', title: 'A loose page' },
  ],
}

function seed(client: QueryClient) {
  client.setQueryData(campaignQueryKeys.investigator('story-campaign', 'harvey'), {
    playerName: 'Abigail',
    characterSheet,
  })
  client.setQueryData(nonPlayerEntityQueryKeys.humanNpc('story-campaign', 'knott'), {
    age: 62,
    details: { shortDescription: 'The landlord, all smiles.' },
  })
  client.setQueryData(nonPlayerEntityQueryKeys.mythosCreature('story-campaign', 'ghoul'), {
    details: { creatureKind: 'Mythos', descriptionAndSensoryCues: 'A hunched figure with hooves.' },
  })
  client.setQueryData(itemQueryKeys.detail('story-campaign', 'diary'), {
    holder: { investigatorId: 'harvey' },
    scenes: [{ scenarioId: 'scenario-1', scenarioTitle: 'The Haunting', id: 'scene-1', title: 'The Corbitt House', status: 'Active' }],
    playerFacingDescription: diaryDescription,
  })
  client.setQueryData(mentionTargetQueryKeys.list('story-campaign'), targets)
}

function entry(overrides: Partial<MentionNameEntry> & Pick<MentionNameEntry, 'targetType' | 'targetId' | 'name'>): MentionNameEntry {
  return { ownerType: null, ownerId: null, ownerScenarioId: null, revealedToPresentCount: null, ...overrides }
}

interface SummaryStoryProps {
  target: MentionTarget
  names: MentionNameEntry[]
  storyMaterial?: MentionSummaryMaterial
  seedData?: (client: QueryClient) => void
}

function SummaryStory({ target, names, storyMaterial = material, seedData }: SummaryStoryProps) {
  return (
    <StoryProviders
      seed={(client) => {
        seed(client)
        seedData?.(client)
      }}
    >
      <MentionNamesProvider mentions={names}>
        <MentionSummary target={target} material={storyMaterial} />
      </MentionNamesProvider>
    </StoryProviders>
  )
}

const meta = {
  title: 'ScenarioPreparation/MentionSummary',
  component: SummaryStory,
} satisfies Meta<typeof SummaryStory>

export default meta
type Story = StoryObj<typeof meta>

export const Investigator: Story = {
  args: {
    target: { targetType: 'Investigator', targetId: 'harvey', ownerType: null, ownerId: null },
    names: [entry({ targetType: 'Investigator', targetId: 'harvey', name: 'Harvey Walters' })],
  },
}

export const InvestigatorPreparedWithoutValues: Story = {
  args: {
    target: { targetType: 'Investigator', targetId: 'harvey', ownerType: null, ownerId: null },
    names: [entry({ targetType: 'Investigator', targetId: 'harvey', name: 'Harvey Walters' })],
    storyMaterial: { ...material, status: 'Prepared', investigatorsPresent: [] },
    seedData: (client) => {
      client.setQueryData(campaignQueryKeys.investigator('story-campaign', 'harvey'), { playerName: null, characterSheet: nullSheet })
    },
  },
}

export const HumanNpc: Story = {
  args: {
    target: { targetType: 'HumanNpc', targetId: 'knott', ownerType: null, ownerId: null },
    names: [entry({ targetType: 'HumanNpc', targetId: 'knott', name: 'Mr. Knott' })],
  },
}

export const HumanNpcWithoutValues: Story = {
  args: {
    target: { targetType: 'HumanNpc', targetId: 'stranger', ownerType: null, ownerId: null },
    names: [entry({ targetType: 'HumanNpc', targetId: 'stranger', name: 'A stranger' })],
    seedData: (client) => {
      client.setQueryData(nonPlayerEntityQueryKeys.humanNpc('story-campaign', 'stranger'), { age: null, details: { shortDescription: null } })
    },
  },
}

export const MythosCreature: Story = {
  args: {
    target: { targetType: 'MythosCreature', targetId: 'ghoul', ownerType: null, ownerId: null },
    names: [entry({ targetType: 'MythosCreature', targetId: 'ghoul', name: 'Ghoul' })],
  },
}

export const MythosCreatureWithoutValues: Story = {
  args: {
    target: { targetType: 'MythosCreature', targetId: 'shambler', ownerType: null, ownerId: null },
    names: [entry({ targetType: 'MythosCreature', targetId: 'shambler', name: 'A shambler' })],
    seedData: (client) => {
      client.setQueryData(nonPlayerEntityQueryKeys.mythosCreature('story-campaign', 'shambler'), {
        details: { creatureKind: null, descriptionAndSensoryCues: null },
      })
    },
  },
}

export const Item: Story = {
  args: {
    target: { targetType: 'Item', targetId: 'diary', ownerType: null, ownerId: null },
    names: [entry({ targetType: 'Item', targetId: 'diary', name: "Walter Corbitt's diary" })],
  },
}

export const ItemWithoutValues: Story = {
  args: {
    target: { targetType: 'Item', targetId: 'loose', ownerType: null, ownerId: null },
    names: [entry({ targetType: 'Item', targetId: 'loose', name: 'A loose idol' })],
    seedData: (client) => {
      client.setQueryData(itemQueryKeys.detail('story-campaign', 'loose'), {
        holder: null,
        scenes: [],
        playerFacingDescription: { root: { type: 'root', children: [] } },
      })
    },
  },
}

export const HandoutWithReveals: Story = {
  args: {
    target: { targetType: 'Handout', targetId: 'page', ownerType: 'Scene', ownerId: 'scene-1' },
    names: [entry({ targetType: 'Handout', targetId: 'page', ownerType: 'Scene', ownerId: 'scene-1', name: 'Diary page', revealedToPresentCount: 2 })],
  },
}

export const HandoutWithoutReveals: Story = {
  args: {
    target: { targetType: 'Handout', targetId: 'unrevealed', ownerType: 'Item', ownerId: 'diary' },
    names: [entry({ targetType: 'Handout', targetId: 'unrevealed', ownerType: 'Item', ownerId: 'diary', name: 'A loose page' })],
  },
}

export const NarrowHandout: Story = {
  args: {
    target: { targetType: 'Handout', targetId: 'page', ownerType: 'Scene', ownerId: 'scene-1' },
    names: [entry({ targetType: 'Handout', targetId: 'page', ownerType: 'Scene', ownerId: 'scene-1', name: 'Diary page', revealedToPresentCount: 0 })],
  },
  decorators: [
    (Story) => (
      <div style={{ width: 320 }}>
        <Story />
      </div>
    ),
  ],
}
