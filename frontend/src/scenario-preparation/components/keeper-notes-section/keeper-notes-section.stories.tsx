import type { Meta, StoryObj } from '@storybook/react-vite'
import { userEvent, within } from 'storybook/test'
import type { LexicalEditor } from 'lexical'
import { $createParagraphNode, $createTextNode, $getRoot } from 'lexical'
import { act, useMemo } from 'react'
import type { QueryClient } from '@tanstack/react-query'

import { useSidePanel } from '@/shared/hooks/useSidePanel'
import { SidePanelScopeProvider } from '@/shared/components/side-panel/side-panel-scope'
import { StoryMsal } from '@/shared/storybook/storyMsal'
import { StoryProviders } from '@/shared/storybook/storyProviders'
import type { RichTextDocument } from '@/shared/types/RichText'

import { KeeperNotesSection, type MentionPanels } from './keeper-notes-section'

// Keeper notes editing with autosave (specs/scenario-preparation/ux.md section 73).

const notes = (text: string): RichTextDocument => ({
  root: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', text }] }] },
})

function PageStory() {
  return (
    <StoryMsal tokens="granted">
      <StoryProviders>
        <KeeperNotesSection campaignId="story-campaign" scenarioId="story-scenario" sceneId="story-scene" keeperNotes={notes('Walter is in the cellar.')} notesVersion={4} />
      </StoryProviders>
    </StoryMsal>
  )
}

const meta = {
  title: 'ScenarioPreparation/KeeperNotesSection',
  component: PageStory,
} satisfies Meta<typeof PageStory>

export default meta
type Story = StoryObj<typeof meta>

export const ReadingWithNotes: Story = {}

// Run's collapsible reading state (specs/scene-play/ux.md section 25.1): the same section with Hide/Show and Edit.
function RunStory() {
  return (
    <StoryMsal tokens="granted">
      <StoryProviders>
        <KeeperNotesSection campaignId="story-campaign" scenarioId="story-scenario" sceneId="story-scene" keeperNotes={notes('Walter is in the cellar.')} notesVersion={4} collapsible />
      </StoryProviders>
    </StoryMsal>
  )
}

export const RunReadingOpen: Story = {
  render: () => <RunStory />,
}

export const RunReadingCollapsed: Story = {
  render: () => <RunStory />,
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Hide Keeper notes' }))
  },
}

export const RunEditing: Story = {
  render: () => <RunStory />,
  play: async ({ canvasElement }) => {
    await openEditor(within(canvasElement))
  },
}

export const RunSaving: Story = {
  render: () => <RunStory />,
  play: async ({ canvasElement }) => {
    const restore = stubNotesFetch(() => new Promise(() => undefined))
    try {
      const box = await openEditor(within(canvasElement))
      await setNotes(box, 'Walter is in the cellar, twice.')
      await within(canvasElement).findByText('Saving...')
    } finally {
      restore()
    }
  },
}

export const RunFailed: Story = {
  render: () => <RunStory />,
  play: async ({ canvasElement }) => {
    const restore = stubNotesFetch(() => Promise.reject(new Error('The network is down')))
    try {
      const canvas = within(canvasElement)
      await setNotes(await openEditor(canvas), 'Walter is in the cellar, twice.')
      await canvas.findByText("Couldn't save your changes.", undefined, { timeout: 15000 })
    } finally {
      restore()
    }
  },
}

export const RunConflict: Story = {
  render: () => <RunStory />,
  play: async ({ canvasElement }) => {
    const restore = stubNotesFetch(() =>
      Promise.resolve(
        new Response(JSON.stringify({ keeperNotes: notes('Newer'), notesVersion: 5 }), {
          status: 409,
          headers: { 'Content-Type': 'application/problem+json' },
        }),
      ),
    )
    try {
      const canvas = within(canvasElement)
      await setNotes(await openEditor(canvas), 'Mine')
      await canvas.findByText('These Keeper notes were changed in another window.')
    } finally {
      restore()
    }
  },
}

export const ReadingWithoutNotes: Story = {
  render: () => (
    <StoryMsal tokens="granted">
      <StoryProviders>
        <KeeperNotesSection campaignId="story-campaign" scenarioId="story-scenario" sceneId="story-scene" keeperNotes={null} notesVersion={0} />
      </StoryProviders>
    </StoryMsal>
  ),
}

interface EditableElement extends HTMLElement {
  __lexicalEditor?: LexicalEditor
}

async function openEditor(canvas: ReturnType<typeof within>) {
  await userEvent.click(canvas.getByRole('button', { name: 'Edit Keeper notes' }))
  return canvas.getByRole('textbox', { name: 'Keeper notes' }) as EditableElement
}

async function setNotes(box: EditableElement, value: string) {
  const editor = box.__lexicalEditor as LexicalEditor
  await act(async () => {
    editor.update(() => {
      $getRoot()
        .clear()
        .append($createParagraphNode().append($createTextNode(value)))
    })
  })
}

function stubNotesFetch(handler: () => Promise<Response>) {
  const original = window.fetch
  window.fetch = (() => handler()) as typeof fetch
  return () => {
    window.fetch = original
  }
}

const savedResponse = (keeperNotes: unknown, notesVersion: number) =>
  new Response(JSON.stringify({ keeperNotes, notesVersion }), { status: 200, headers: { 'Content-Type': 'application/json' } })

export const EditingIdle: Story = {
  play: async ({ canvasElement }) => {
    await openEditor(within(canvasElement))
  },
}

export const Saving: Story = {
  play: async ({ canvasElement }) => {
    const restore = stubNotesFetch(() => new Promise(() => undefined))
    try {
      const box = await openEditor(within(canvasElement))
      await setNotes(box, 'Walter is in the cellar, twice.')
      await within(canvasElement).findByText('Saving...')
    } finally {
      restore()
    }
  },
}

export const Saved: Story = {
  play: async ({ canvasElement }) => {
    const restore = stubNotesFetch(() => Promise.resolve(savedResponse(notes('Walter is in the cellar, twice.'), 5)))
    try {
      const canvas = within(canvasElement)
      await setNotes(await openEditor(canvas), 'Walter is in the cellar, twice.')
      await canvas.findByText('All changes saved')
    } finally {
      restore()
    }
  },
}

export const Retrying: Story = {
  play: async ({ canvasElement }) => {
    const restore = stubNotesFetch(() => Promise.reject(new Error('The network is down')))
    try {
      const canvas = within(canvasElement)
      await setNotes(await openEditor(canvas), 'Walter is in the cellar, twice.')
      await canvas.findByText("Couldn't save. Retrying...")
    } finally {
      restore()
    }
  },
}

export const Failed: Story = {
  play: async ({ canvasElement }) => {
    const restore = stubNotesFetch(() => Promise.reject(new Error('The network is down')))
    try {
      const canvas = within(canvasElement)
      await setNotes(await openEditor(canvas), 'Walter is in the cellar, twice.')
      await canvas.findByText("Couldn't save your changes.", undefined, { timeout: 15000 })
    } finally {
      restore()
    }
  },
}

export const Offline: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await setNotes(await openEditor(canvas), 'Walter is in the cellar, twice.')
    await act(async () => {
      window.dispatchEvent(new Event('offline'))
    })
    await canvas.findByText("You're offline. Your changes will save when you're back online.")
    await act(async () => {
      window.dispatchEvent(new Event('online'))
    })
  },
}

export const OfflineAfterDone: Story = {
  play: async ({ canvasElement }) => {
    const restore = stubNotesFetch(() => new Promise(() => undefined))
    try {
      const canvas = within(canvasElement)
      const box = await openEditor(canvas)
      await setNotes(box, 'Walter is in the cellar, twice.')
      await act(async () => {
        window.dispatchEvent(new Event('offline'))
      })
      await userEvent.click(canvas.getByRole('button', { name: 'Done' }))
      await canvas.findByText("Your changes aren't saved yet. Keep this page open until you're back online, then select Done.")
      await act(async () => {
        window.dispatchEvent(new Event('online'))
      })
    } finally {
      restore()
    }
  },
}

export const Conflict: Story = {
  play: async ({ canvasElement }) => {
    const restore = stubNotesFetch(() =>
      Promise.resolve(
        new Response(JSON.stringify({ keeperNotes: notes('Newer'), notesVersion: 5 }), {
          status: 409,
          headers: { 'Content-Type': 'application/problem+json' },
        }),
      ),
    )
    try {
      const canvas = within(canvasElement)
      await setNotes(await openEditor(canvas), 'Mine')
      await canvas.findByText('These Keeper notes were changed in another window.')
    } finally {
      restore()
    }
  },
}

export const Refused: Story = {
  play: async ({ canvasElement }) => {
    const restore = stubNotesFetch(
      () => Promise.resolve(new Response(JSON.stringify({ errors: { keeperNotes: ['x'] } }), { status: 400 })),
    )
    try {
      const canvas = within(canvasElement)
      await setNotes(await openEditor(canvas), 'Mine')
      await canvas.findByText("These Keeper notes can't be saved. Shorten them or remove unsupported content.")
    } finally {
      restore()
    }
  },
}

export const TooLong: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await setNotes(await openEditor(canvas), `x${'a'.repeat(300_000)}`)
    await canvas.findByText('Keeper notes are too long. Shorten them and try again.')
  },
}

export const SceneGone: Story = {
  play: async ({ canvasElement }) => {
    const restore = stubNotesFetch(() => Promise.resolve(new Response(null, { status: 404 })))
    try {
      const canvas = within(canvasElement)
      await setNotes(await openEditor(canvas), 'Mine')
      await canvas.findByText("We couldn't find this Scene any more. Copy anything you need.")
    } finally {
      restore()
    }
  },
}

// Mentions in Scene Keeper notes (specs/mentions/ux.md sections 4, 5 and 10).
function storyMembers() {
  return [
    {
      memberId: 'm1',
      displayName: 'Harvey Walters',
      role: 'Player',
      isYou: false,
      investigator: { visibility: 'Visible', id: 'i1', name: 'Harvey Walters', status: 'Approved' },
    },
  ]
}

const knottMention = (lastKnownName: string): RichTextDocument => ({
  root: {
    type: 'root',
    children: [
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: 'Meet ' },
          { type: 'mention', version: 1, targetType: 'HumanNpc', targetId: 'n1', lastKnownName, ownerType: null, ownerId: null },
          { type: 'text', text: ' soon.' },
        ],
      },
    ],
  },
})

const storyMentionMaterial = (name: string | null) => ({
  status: 'Prepared' as const,
  investigatorsPresent: [] as string[],
  nonPlayerEntityLinks: [
    {
      id: 'l1',
      nonPlayerEntity: { id: 'n1', type: 'HumanNpc' as const, name: 'Mr. Knott' },
      playerFacingName: 'The landlord',
      playerFacingDescription: null,
    },
  ],
  itemLinks: [],
  handouts: [],
  keeperNotesMentions: [{ targetType: 'HumanNpc' as const, targetId: 'n1', ownerType: null, ownerId: null, ownerScenarioId: null, name, revealedToPresentCount: null }],
})

function MentionsStory({ document, name }: { document: RichTextDocument; name: string | null }) {
  return (
    <StoryMsal tokens="granted">
      <StoryProviders seed={seedMentionTargets}>
        <KeeperNotesSection
          campaignId="story-campaign"
          scenarioId="story-scenario"
          sceneId="story-scene"
          keeperNotes={document}
          notesVersion={4}
          mentionMaterial={storyMentionMaterial(name)}
        />
      </StoryProviders>
    </StoryMsal>
  )
}

export const ReadingWithLiveMention: Story = {
  render: () => <MentionsStory document={knottMention('Old name')} name="Mr. Knott" />,
}

export const ReadingWithRemovedMention: Story = {
  render: () => <MentionsStory document={knottMention('Mr. Knott')} name={null} />,
}

// Reading with Mentions on the Active Scene (specs/mentions/ux.md section 6): a Mention of linked material opens its
// side panel on a plain click, so the story names the panel the click navigation carries.
function ActiveSceneMentionsStory({ document, name }: { document: RichTextDocument; name: string | null }) {
  return (
    <StoryMsal tokens="granted">
      <StoryProviders seed={seedMentionTargets}>
        <SidePanelScopeProvider>
          <ActiveSceneMentionSection document={document} name={name} />
        </SidePanelScopeProvider>
      </StoryProviders>
    </StoryMsal>
  )
}

function ActiveSceneMentionSection({ document, name }: { document: RichTextDocument; name: string | null }) {
  const { open } = useSidePanel()
  const mentionPanels: MentionPanels = useMemo(
    () => ({ panelOf: () => ({ type: 'entity', linkId: 'story-link' }), openPanel: open }),
    [open],
  )
  return (
    <KeeperNotesSection
      campaignId="story-campaign"
      scenarioId="story-scenario"
      sceneId="story-scene"
      keeperNotes={document}
      notesVersion={4}
      mentionMaterial={storyMentionMaterial(name)}
      mentionPanels={mentionPanels}
    />
  )
}

function seedMentionTargets(client: QueryClient) {
  client.setQueryData(['campaigns', 'story-campaign', 'members'], storyMembers())
  client.setQueryData(['campaigns', 'story-campaign', 'mention-targets', 'list'], {
    investigators: [{ id: 'i1', name: 'Harvey Walters' }],
    nonPlayerEntities: [],
    items: [],
    handouts: [],
  })
}

export const ReadingWithMentionsOnActiveScene: Story = {
  render: () => <ActiveSceneMentionsStory document={knottMention('Old name')} name="Mr. Knott" />,
}

export const EditingWithMentionMenu: Story = {
  render: () => <MentionsStory document={knottMention('Mr. Knott')} name="Mr. Knott" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Edit Keeper notes' }))
    const box = canvas.getByRole('textbox', { name: 'Keeper notes' })
    box.focus()
    await userEvent.keyboard('{End}@')
    await canvas.findByRole('listbox', { name: 'Mention suggestions' })
  },
}
