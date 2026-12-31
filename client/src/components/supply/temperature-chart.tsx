'use client'

import { useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { formatDate, shortAddress } from '@/lib/supplyChain'
import { formatCelsius, type TemperatureLog } from '@/lib/temperature'

/** The chart keeps the latest readings only, so that the points stay readable. */
const READINGS_SHOWN = 30
const WIDTH = 640
const HEIGHT = 220
const PAD = { top: 16, right: 16, bottom: 12, left: 52 }

/** Line of the temperatures a sensor recorded, with the allowed range behind it. */
export function TemperatureChart({ log }: { log: TemperatureLog }) {
  const [active, setActive] = useState<number | null>(null)
  const { range } = log
  const readings = log.readings.slice(-READINGS_SHOWN)
  const last = readings.at(-1)
  if (!last) return <p className="text-muted-foreground">No temperature recorded yet.</p>

  const alerts = log.readings.filter((r) => r.alert).length
  const values = [...readings.map((r) => r.celsius), ...(range ? [range.min, range.max] : [])]
  const low = Math.floor(Math.min(...values) - 1)
  const high = Math.ceil(Math.max(...values) + 1)
  const x = (i: number) =>
    PAD.left + ((readings.length === 1 ? 0.5 : i / (readings.length - 1)) * (WIDTH - PAD.left - PAD.right))
  const y = (celsius: number) => PAD.top + ((high - celsius) / (high - low)) * (HEIGHT - PAD.top - PAD.bottom)
  const ticks = range ? [range.min, range.max] : [low, high]
  const shown = active === null ? undefined : readings[active]

  const handleMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const position = ((event.clientX - box.left) / box.width) * WIDTH
    const share = (position - PAD.left) / (WIDTH - PAD.left - PAD.right)
    setActive(Math.min(readings.length - 1, Math.max(0, Math.round(share * (readings.length - 1)))))
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <p>
          <span className="text-2xl font-semibold">{formatCelsius(last.celsius)}</span>{' '}
          <span className="text-sm text-muted-foreground">last reading</span>
        </p>
        {range && (
          <p className="text-sm text-muted-foreground">
            Allowed: {formatCelsius(range.min)} to {formatCelsius(range.max)}
          </p>
        )}
        {alerts > 0 ? (
          <p className="flex items-center gap-1.5 text-sm font-medium text-destructive">
            <TriangleAlert className="h-4 w-4" aria-hidden />
            {alerts} {alerts === 1 ? 'alert' : 'alerts'} out of range
          </p>
        ) : (
          range && <p className="text-sm">No alert</p>
        )}
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="w-full touch-pan-y"
          role="img"
          aria-label={`Temperature: ${readings.length} readings, last ${formatCelsius(last.celsius)}, ${alerts} alerts`}
          onPointerMove={handleMove}
          onPointerDown={handleMove}
          onPointerLeave={() => setActive(null)}
        >
          {range && (
            <rect
              x={PAD.left}
              width={WIDTH - PAD.left - PAD.right}
              y={y(range.max)}
              height={y(range.min) - y(range.max)}
              className="fill-muted"
            />
          )}
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(tick)} y2={y(tick)} className="stroke-border" />
              <text x={PAD.left - 8} y={y(tick)} dominantBaseline="middle" textAnchor="end" className="fill-muted-foreground text-[26px] sm:text-[13px]">
                {tick}°
              </text>
            </g>
          ))}
          {active !== null && (
            <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={HEIGHT - PAD.bottom} className="stroke-muted-foreground" />
          )}
          <polyline
            points={readings.map((r, i) => `${x(i)},${y(r.celsius)}`).join(' ')}
            fill="none"
            stroke="var(--viz-1)"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          {readings.map(
            (r, i) =>
              (r.alert || i === active || i === readings.length - 1) && (
                <circle
                  key={i}
                  cx={x(i)}
                  cy={y(r.celsius)}
                  r={5}
                  strokeWidth={2}
                  className={r.alert ? 'fill-destructive stroke-card' : 'stroke-card'}
                  fill="var(--viz-1)"
                />
              ),
          )}
        </svg>
        {active !== null && shown && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md"
            style={{ left: `${Math.min(82, Math.max(18, (x(active) / WIDTH) * 100))}%` }}
          >
            <span className="font-medium">{formatCelsius(shown.celsius)}</span>
            {shown.alert && ' (alert)'} · {formatDate(shown.timestamp)}
          </div>
        )}
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">
          See the {readings.length === 1 ? 'reading' : `last ${readings.length} readings`}
        </summary>
        <ul className="mt-2 divide-y">
          {readings.toReversed().map((r, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-x-4 py-1.5">
              <span className={r.alert ? 'font-medium text-destructive' : ''}>
                {formatCelsius(r.celsius)}
                {r.alert && ' (alert)'}
              </span>
              <span className="text-muted-foreground">
                {formatDate(r.timestamp)}, sensor {shortAddress(r.sensor)}
              </span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}
