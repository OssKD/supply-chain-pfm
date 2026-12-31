import type { City } from '@/lib/cities'
import { buildJourney } from '@/lib/journey'
import { MOROCCO_OUTLINE } from '@/lib/moroccoOutline'
import type { ActorRow, MovementRow } from '@/lib/supplyChain'

const WIDTH = 480
const HEIGHT = 320
const PADDING = 60
/** Smallest height shown, in degrees of latitude, so that nearby cities do not fill the whole map */
const MIN_SPAN = 1.2
/** One degree of longitude is shorter than one degree of latitude in Morocco */
const LON_RATIO = Math.cos((32 * Math.PI) / 180)

const PIN = 13
const LABEL_HEIGHT = 20

type Box = { x: number; y: number; width: number; height: number }
type Point = { x: number; y: number }
type Curve = { start: Point; middle: Point; end: Point }

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

/** Zoom and position that show every city. */
function fitCities(cities: City[]) {
  const xs = cities.map((c) => c.lon * LON_RATIO)
  const ys = cities.map((c) => -c.lat)
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const scale = Math.min(
    (WIDTH - 2 * PADDING) / Math.max(right - left, MIN_SPAN),
    (HEIGHT - 2 * PADDING) / Math.max(bottom - top, MIN_SPAN),
  )
  return {
    scale,
    offsetX: WIDTH / 2 - ((left + right) / 2) * scale,
    offsetY: HEIGHT / 2 - ((top + bottom) / 2) * scale,
  }
}

/** Curved line between two pins, stopping just before them. */
function curveBetween(from: Point, to: Point): Curve {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy) || 1
  const bend = Math.min(length * 0.18, 30)
  const middle = { x: (from.x + to.x) / 2 - (dy / length) * bend, y: (from.y + to.y) / 2 + (dx / length) * bend }
  const towardsMiddle = (p: Point, gap: number) => {
    const d = Math.hypot(middle.x - p.x, middle.y - p.y) || 1
    return { x: p.x + ((middle.x - p.x) / d) * gap, y: p.y + ((middle.y - p.y) / d) * gap }
  }
  return { start: towardsMiddle(from, PIN), middle, end: towardsMiddle(to, PIN + 5) }
}

/** Position on a quadratic Bezier curve, `t` going from 0 to 1. */
function pointOnCurve({ start, middle, end }: Curve, t: number): Point {
  const at = (a: number, b: number, c: number) => (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t ** 2 * c
  return { x: at(start.x, middle.x, end.x), y: at(start.y, middle.y, end.y) }
}

const curvePath = ({ start, middle, end }: Curve) => {
  const text = (p: Point) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`
  return `M${text(start)} Q${text(middle)} ${text(end)}`
}

/** Puts each city name beside its pin, on the first side where it covers no pin, line or other name. */
function placeLabels(points: Point[], names: string[], curves: Curve[]): Box[] {
  const taken: Box[] = [
    ...points.map(({ x, y }) => ({ x: x - PIN, y: y - PIN, width: 2 * PIN, height: 2 * PIN })),
    ...curves.flatMap((curve) =>
      Array.from({ length: 21 }, (_, i) => {
        const { x, y } = pointOnCurve(curve, i / 20)
        return { x: x - 4, y: y - 4, width: 8, height: 8 }
      }),
    ),
  ]
  return points.map(({ x, y }, i) => {
    const width = names[i].length * 9 + 8
    const middle = y - LABEL_HEIGHT / 2
    const options = [
      { x: x + PIN + 4, y: middle },
      { x: x - PIN - 4 - width, y: middle },
      { x: x - width / 2, y: y - PIN - 4 - LABEL_HEIGHT },
      { x: x - width / 2, y: y + PIN + 4 },
    ].map((position) => ({ ...position, width, height: LABEL_HEIGHT }))
    const box =
      options.find((o) => o.x >= 0 && o.x + width <= WIDTH && !taken.some((other) => overlaps(o, other))) ?? options[0]
    taken.push(box)
    return box
  })
}

type JourneyMapProps = { movements: MovementRow[]; actors: ActorRow[] }

/** Cities a product went through. Drawn without any online map, so it works offline. */
export function JourneyMap({ movements, actors }: JourneyMapProps) {
  const { stops, legs } = buildJourney(movements, actors)
  if (stops.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        The journey starts when the supplier sends the materials.
      </p>
    )
  }

  // Keeps the number of each stop, because unknown cities are in the list but not on the map.
  const onMap = stops.flatMap((stop, index) => (stop.city ? [{ index, city: stop.city }] : []))
  const { scale, offsetX, offsetY } = fitCities(onMap.map((s) => s.city))
  const points = onMap.map(({ city }) => ({
    x: city.lon * LON_RATIO * scale + offsetX,
    y: -city.lat * scale + offsetY,
  }))
  const pointOf = (index: number) => points[onMap.findIndex((s) => s.index === index)]
  const curves = legs.flatMap(([from, to]) => {
    const [start, end] = [pointOf(from), pointOf(to)]
    return start && end ? [curveBetween(start, end)] : []
  })
  const labels = placeLabels(
    points,
    onMap.map((s) => s.city.name),
    curves,
  )

  return (
    <div className="space-y-4">
      {onMap.length > 0 && (
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={`Map of the journey: ${stops.map((s) => s.place).join(', ')}`}
          className="mx-auto w-full max-w-2xl rounded-lg border bg-muted"
        >
          <defs>
            <marker id="journey-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M0 0L10 5L0 10Z" className="fill-primary" />
            </marker>
          </defs>
          <path
            d={MOROCCO_OUTLINE}
            transform={`translate(${offsetX} ${offsetY}) scale(${scale * LON_RATIO} ${-scale})`}
            vectorEffect="non-scaling-stroke"
            className="fill-accent stroke-muted-foreground/50"
          />
          {curves.map((curve, i) => (
            <path
              key={i}
              d={curvePath(curve)}
              markerEnd="url(#journey-arrow)"
              className="fill-none stroke-primary stroke-[2.5]"
            />
          ))}
          {onMap.map(({ index, city }, i) => (
            <g key={city.name}>
              <circle cx={points[i].x} cy={points[i].y} r={PIN} className="fill-primary" />
              <text
                x={points[i].x}
                y={points[i].y}
                textAnchor="middle"
                dominantBaseline="central"
                className="fill-primary-foreground text-[14px] font-semibold"
              >
                {index + 1}
              </text>
              <text
                x={labels[i].x + labels[i].width / 2}
                y={labels[i].y + labels[i].height / 2}
                textAnchor="middle"
                dominantBaseline="central"
                paintOrder="stroke"
                className="fill-foreground stroke-card stroke-[4] text-[16px] font-semibold"
              >
                {city.name}
              </text>
            </g>
          ))}
        </svg>
      )}
      <ol className="space-y-2 text-sm">
        {stops.map((stop, index) => (
          <li key={stop.place} className="flex gap-2">
            <span className="font-semibold text-primary">{index + 1}.</span>
            <span>
              <span className="font-medium">{stop.place}</span>
              <span className="text-muted-foreground">: {stop.companies.join(', ')}</span>
              {!stop.city && <span className="block text-muted-foreground">This city is not on the map.</span>}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
