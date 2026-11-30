import { Link } from '@tanstack/react-router'
import { useRef, useState, type FocusEvent, type MouseEvent, type PointerEvent } from 'react'

import { isKeyboardFocus } from '@/shared/components/mention-chip/isKeyboardFocus'
import { MentionChipBody } from '@/shared/components/mention-chip/mention-chip'
import { useMentionSummary } from '@/shared/components/mention-chip/mention-summary-context'
import type { MentionOpening } from '@/shared/components/mention-chip/mention-opening-context'
import { isPlainClick, type MentionPageLink, type MentionTarget } from '@/shared/components/mention-chip/mentionPage'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/shared/components/ui/hover-card'
import { Popover, PopoverAnchor, PopoverContent } from '@/shared/components/ui/popover'

const CHIP_LINK_CLASS = 'cursor-pointer rounded underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'

interface LiveMentionChipProps {
  target: MentionTarget
  shownName: string
  page: MentionPageLink
  opening: MentionOpening
}

/**
 * A live Mention chip in the reading state (specs/mentions/ux.md sections 6 and 7): a link to its target's page that
 * opens the fitting side panel on a plain click. With a summary, hovering or keyboard focus opens the HoverCard, and
 * a tap opens the Popover with a link to the page; Escape closes either, and blur closes the card at once. Without a
 * summary the chip is the plain MEN-003 link.
 */
export function LiveMentionChip({ target, shownName, page, opening }: LiveMentionChipProps) {
  const summary = useMentionSummary()
  const [cardOpen, setCardOpen] = useState(false)
  const [popoverOpen, setPopoverOpen] = useState(false)
  const triggerRef = useRef<HTMLAnchorElement>(null)
  // The pointer that last touched the chip (D4): a tap opens the Popover instead of the panel. Pointer enter covers a
  // mouse that hovers after an earlier tap, so the card still opens for it.
  const pointerRef = useRef<string | null>(null)
  // Set while returning focus to the chip after the Popover closes, so the programmatic focus never opens the card.
  const skipCardOpenRef = useRef(false)
  // The loaded summary's screen-reader description, found in the open card (ux.md section 7.6). While loading or after
  // a failure there is none, and the link's accessible name stays the shown name throughout.
  const [descriptionElementId, setDescriptionElementId] = useState<string | null>(null)

  const openPanel = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isPlainClick(event)) {
      return
    }
    if (pointerRef.current === 'touch') {
      event.preventDefault()
      setPopoverOpen(true)
      return
    }
    const panel = opening.panelOf?.(target) ?? null
    if (panel === null || opening.openPanel === undefined) {
      return
    }
    event.preventDefault()
    opening.openPanel(panel, event.currentTarget)
  }

  if (summary === null) {
    return (
      <Link {...page} onClick={openPanel} className={CHIP_LINK_CLASS}>
        <MentionChipBody removed={false} targetType={target.targetType} shownName={shownName} />
      </Link>
    )
  }

  const recordPointer = (event: PointerEvent<HTMLAnchorElement>) => {
    pointerRef.current = event.pointerType
  }

  const handleCardOpenChange = (open: boolean) => {
    // The hover card never opens from touch (ux.md section 7.2); the tap opens the Popover instead.
    if (open && pointerRef.current === 'touch') {
      return
    }
    setCardOpen(open)
  }

  const handleFocus = (event: FocusEvent<HTMLAnchorElement>) => {
    // Keyboard focus opens at once; a mouse click or a tap that moves focus does not open it at once.
    if (skipCardOpenRef.current) {
      skipCardOpenRef.current = false
      return
    }
    if (isKeyboardFocus(event.currentTarget)) {
      setCardOpen(true)
    }
  }

  const handlePopoverOpenChange = (open: boolean) => {
    setPopoverOpen(open)
    // The Popover has an anchor, not a trigger, so Radix cannot return focus itself: the chip link takes it back on
    // every close (ux.md section 7.5). The flag keeps the programmatic focus from opening the card, which Escape just
    // closed.
    if (!open) {
      skipCardOpenRef.current = true
      triggerRef.current?.focus()
    }
  }

  const handleBlur = () => {
    setCardOpen(false)
  }

  const registerDescription = (root: HTMLDivElement | null) => {
    setDescriptionElementId(root?.querySelector('[data-summary-description]')?.id ?? null)
  }

  return (
    <Popover open={popoverOpen} onOpenChange={handlePopoverOpenChange}>
      <HoverCard open={cardOpen} onOpenChange={handleCardOpenChange} openDelay={300} closeDelay={200}>
        <HoverCardTrigger asChild>
          <PopoverAnchor asChild>
            <Link
              {...page}
              ref={triggerRef}
              onClick={openPanel}
              onFocus={handleFocus}
              onBlur={handleBlur}
              onPointerDown={recordPointer}
              onPointerEnter={recordPointer}
              aria-describedby={descriptionElementId ?? undefined}
              className={CHIP_LINK_CLASS}
            >
              <MentionChipBody removed={false} targetType={target.targetType} shownName={shownName} />
            </Link>
          </PopoverAnchor>
        </HoverCardTrigger>
        <HoverCardContent className="w-72 max-w-[calc(100vw-2rem)]">
          <div ref={registerDescription}>{summary.render(target)}</div>
        </HoverCardContent>
      </HoverCard>
      <PopoverContent className="max-w-[calc(100vw-2rem)]">
        <div ref={registerDescription} className="flex flex-col gap-2">
          {summary.render(target)}
          <Link {...page} className="inline-flex min-h-6 min-w-6 items-center text-sm underline underline-offset-4">
            Open {shownName}
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  )
}
