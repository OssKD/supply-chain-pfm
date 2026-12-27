import {
  ACTION_LABELS,
  ROLE,
  ROLE_LABELS,
  findActor,
  formatDate,
  type ActorRow,
  type MovementRow,
} from '@/lib/supplyChain'

type HistoryTimelineProps = { movements: MovementRow[]; actors: ActorRow[] }

/** Who acted, when, where and on how many units, oldest first. */
export function HistoryTimeline({ movements, actors }: HistoryTimelineProps) {
  return (
    <ol className="relative space-y-6 border-l border-border pl-6">
      {movements.map((m, index) => {
        const actor = findActor(actors, m.actorRole, m.actorId)
        const from = m.fromRole !== ROLE.NONE && m.fromRole !== m.actorRole ? findActor(actors, m.fromRole, m.fromId) : undefined
        return (
          <li key={index} className="relative">
            <span className="absolute -left-[31px] top-1.5 h-2.5 w-2.5 rounded-full bg-foreground ring-4 ring-card" />
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <p className="font-semibold text-foreground">
                {ACTION_LABELS[m.action]}
                {m.quantity > 0 && (
                  <span className="font-normal text-muted-foreground">
                    {' '}
                    · {m.quantity} {m.quantity === 1 ? 'unit' : 'units'}
                  </span>
                )}
              </p>
              <time dateTime={new Date(m.timestamp * 1000).toISOString()} className="text-sm text-muted-foreground">
                {formatDate(m.timestamp)}
              </time>
            </div>
            <p className="mt-1 text-sm text-foreground">
              {ROLE_LABELS[m.actorRole]}: {actor?.name ?? 'Unknown'}
              {actor?.place ? `, ${actor.place}` : ''}
              {from ? ` (from ${from.name})` : ''}
            </p>
            <p className="mt-0.5 break-all font-mono text-xs text-muted-foreground">{m.actor}</p>
          </li>
        )
      })}
    </ol>
  )
}
