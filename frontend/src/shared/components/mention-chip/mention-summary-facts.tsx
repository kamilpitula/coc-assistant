import { FileText } from 'lucide-react'
import { useId } from 'react'

import type { MentionTargetType } from '@/shared/components/mention-menu/mention-candidate'
import { TYPE_ICONS } from '@/shared/components/mention-chip/mention-chip'
import { summaryDescription, type SummaryFact } from '@/shared/components/mention-chip/mentionSummaryText'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { cn } from '@/shared/components/utils'

/** What the summary card shows while its reads settle (specs/mentions/ux.md section 7.3). */
export type MentionSummaryStatus = 'loading' | 'error' | 'ready'

interface MentionSummaryFactsProps {
  targetType: MentionTargetType
  title: string
  facts: readonly SummaryFact[]
  status: MentionSummaryStatus
}

/**
 * The shared frame of a Mention summary (specs/mentions/ux.md section 7.3): the header with the type icon and the
 * shown name, then the definition list, three skeleton lines while loading, or the failure copy. A missing value
 * shows an em dash with hidden text, and the Description row is clamped to three lines. Once loaded, the facts also
 * render in a visually hidden span for the chip link's aria-describedby (ux.md section 7.6); the span sits outside
 * the link, in the card.
 */
export function MentionSummaryFacts({ targetType, title, facts, status }: MentionSummaryFactsProps) {
  const Icon = TYPE_ICONS[targetType] ?? FileText
  const descriptionId = useId()

  return (
    <div data-testid="mention-summary" className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Icon aria-hidden="true" className="size-4 shrink-0" />
        <span className="font-semibold">{title}</span>
      </div>
      {status === 'loading' && (
        <>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
        </>
      )}
      {status === 'error' && <p className="text-sm">Couldn&apos;t load this summary.</p>}
      {status === 'ready' && (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {facts.map((fact) => (
              <div key={fact.label} className="contents">
                <dt className="text-muted-foreground">{fact.label}</dt>
                <dd className={cn(fact.clamp && 'line-clamp-3')}>
                  {fact.value ?? (
                    <>
                      <span aria-hidden="true">&mdash;</span>
                      <span className="sr-only">not set</span>
                    </>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <span id={descriptionId} data-summary-description className="sr-only">
            {summaryDescription(facts)}
          </span>
        </>
      )}
    </div>
  )
}
