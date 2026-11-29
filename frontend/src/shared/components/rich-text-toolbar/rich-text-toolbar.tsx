import {
  AtSign,
  Bold,
  Heading2,
  Heading3,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Quote,
  Strikethrough,
  Underline,
  type LucideIcon,
} from 'lucide-react'
import { useRef, useState, type KeyboardEvent } from 'react'

import { Button } from '@/shared/components/ui/button'
import { cn } from '@/shared/components/utils'
import type { ToolbarAction, ToolbarState } from '@/shared/services/richTextToolbar'

export type ToolbarButton = ToolbarAction | 'link' | 'mention'

interface ToolbarItem {
  id: ToolbarButton
  label: string
  Icon: LucideIcon
}

// The order of specs/scenario-preparation/ux.md section 15: text formats, blocks, link. Scene Keeper notes add the
// Mention button as a fourth group after Link (specs/mentions/ux.md section 4.1).
const BASE_ITEMS: readonly ToolbarItem[] = [
  { id: 'bold', label: 'Bold', Icon: Bold },
  { id: 'italic', label: 'Italic', Icon: Italic },
  { id: 'underline', label: 'Underline', Icon: Underline },
  { id: 'strikethrough', label: 'Strikethrough', Icon: Strikethrough },
  { id: 'heading', label: 'Heading', Icon: Heading2 },
  { id: 'subheading', label: 'Subheading', Icon: Heading3 },
  { id: 'quote', label: 'Quote', Icon: Quote },
  { id: 'bulleted-list', label: 'Bulleted list', Icon: List },
  { id: 'numbered-list', label: 'Numbered list', Icon: ListOrdered },
  { id: 'link', label: 'Link', Icon: LinkIcon },
]

const MENTION_ITEM: ToolbarItem = { id: 'mention', label: 'Mention', Icon: AtSign }

/** The index Arrow, Home, and End keys move to, or null for any other key. */
function targetIndex(key: string, current: number, count: number): number | null {
  switch (key) {
    case 'ArrowRight':
      return (current + 1) % count
    case 'ArrowLeft':
      return (current - 1 + count) % count
    case 'Home':
      return 0
    case 'End':
      return count - 1
    default:
      return null
  }
}

interface RichTextToolbarProps {
  state: ToolbarState
  onAction: (button: ToolbarButton) => void
  /** Shows the Mention button after Link, for Scene Keeper notes (specs/mentions/ux.md section 4.1). */
  showMention?: boolean
}

/**
 * The formatting toolbar of the rich-text editor: one tab stop with Arrow, Home, and End navigation, and a toggle
 * button per format (specs/scenario-preparation/ux.md section 15; SP-A11Y-13). Mention is a plain button without
 * aria-pressed; inside a web link it is unavailable.
 */
export function RichTextToolbar({ state, onAction, showMention = false }: RichTextToolbarProps) {
  const [activeIndex, setActiveIndex] = useState(0)
  const buttons = useRef<Array<HTMLButtonElement | null>>([])
  const items = showMention ? [...BASE_ITEMS, MENTION_ITEM] : BASE_ITEMS

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = targetIndex(event.key, index, items.length)
    if (next === null) {
      return
    }
    event.preventDefault()
    setActiveIndex(next)
    buttons.current[next]?.focus()
  }

  return (
    <div role="toolbar" aria-label="Formatting" className="flex flex-wrap gap-1 border-b p-1">
      {items.map((item, index) => {
        const inLink = item.id === 'mention' && state.link
        return (
          <Button
            key={item.id}
            ref={(element) => {
              buttons.current[index] = element
            }}
            type="button"
            variant={item.id === 'mention' ? 'ghost' : state[item.id] ? 'secondary' : 'ghost'}
            size="icon"
            className={cn('size-10', inLink && 'opacity-50')}
            aria-pressed={item.id === 'mention' ? undefined : state[item.id]}
            aria-disabled={inLink || undefined}
            tabIndex={index === activeIndex ? 0 : -1}
            onMouseDown={(event) => event.preventDefault()}
            onFocus={() => setActiveIndex(index)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            onClick={() => {
              setActiveIndex(index)
              if (!inLink) {
                onAction(item.id)
              }
            }}
          >
            <item.Icon aria-hidden="true" />
            <span className="sr-only">{inLink ? 'Mention (not available in a link)' : item.label}</span>
          </Button>
        )
      })}
    </div>
  )
}
