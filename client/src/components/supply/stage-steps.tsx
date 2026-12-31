import { Check } from 'lucide-react'
import { STAGE_HINTS, STAGE_LABELS } from '@/lib/supplyChain'
import { cn } from '@/lib/utils'

type StageStepsProps = {
  /** Stage a product has reached. Leave out to show the chain in general. */
  stage?: number
  /** Number of products at each stage */
  counts?: number[]
  /** Keep the steps in a column on large screens too */
  vertical?: boolean
}

/** The five stages of the chain, from Created to Sold. */
export function StageSteps({ stage, counts, vertical = false }: StageStepsProps) {
  const last = STAGE_LABELS.length - 1
  return (
    <ol className={cn('grid gap-4', !vertical && 'md:grid-cols-5')}>
      {STAGE_LABELS.map((label, index) => {
        const done = stage !== undefined && (index < stage || stage === last)
        const current = stage === index
        const reached = stage === undefined || done || current
        return (
          <li
            key={label}
            aria-current={current ? 'step' : undefined}
            className={cn('flex gap-3', !vertical && 'md:flex-col md:border-t-4 md:pt-4', !vertical && (reached ? 'md:border-primary' : 'md:border-border'))}
          >
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold',
                reached ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground',
              )}
            >
              {done ? <Check className="h-4 w-4" aria-label="Done" /> : index + 1}
            </span>
            <div>
              <p className={cn('font-medium', !reached && 'text-muted-foreground')}>
                {label}
                {current && !done && <span className="font-normal text-primary"> (now)</span>}
              </p>
              <p className="text-sm text-muted-foreground">{STAGE_HINTS[index]}</p>
              {counts && (
                <p className="mt-1 text-sm font-medium">
                  {counts[index]} {counts[index] === 1 ? 'product' : 'products'}
                </p>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
