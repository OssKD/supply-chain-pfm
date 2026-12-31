import { Badge } from '@/components/ui/badge'
import { STAGE_LABELS } from '@/lib/supplyChain'

const SOLD = STAGE_LABELS.length - 1

type StageBadgeProps = { stage: number; recalled?: boolean }

/** Grey: not started. Blue: on its way. Green: finished. Red: recalled, whatever the stage. */
export function StageBadge({ stage, recalled = false }: StageBadgeProps) {
  if (recalled) return <Badge variant="destructive">Recalled</Badge>
  const color =
    stage === 0
      ? 'bg-muted text-foreground'
      : stage === SOLD
        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
        : 'bg-accent text-accent-foreground'
  return <Badge className={color}>{STAGE_LABELS[stage] ?? 'Unknown'}</Badge>
}
