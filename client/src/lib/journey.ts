import { findCity, type City } from './cities'
import { ACTION, ROLE_LABELS, findActor, type ActorRow, type MovementRow } from './supplyChain'

/** One city the product went through, with the companies that handled it there. */
export type JourneyStop = {
  /** City as typed at registration */
  place: string
  /** Position on the map, undefined when the city is unknown */
  city?: City
  companies: string[]
}

/** `legs` are pairs of indexes in `stops`. */
export type Journey = { stops: JourneyStop[]; legs: [number, number][] }

/** Cities in the order the product reached them. Ordering a product moves nothing, so that step is left out. */
export function buildJourney(movements: MovementRow[], actors: ActorRow[]): Journey {
  const stops: JourneyStop[] = []
  const legs: [number, number][] = []

  const visit = (role: number, id: number): number => {
    const actor = findActor(actors, role, id)
    const place = actor?.place.trim() || 'Unknown city'
    const city = findCity(place)
    let index = stops.findIndex((stop) => (city ? stop.city?.name === city.name : stop.place === place))
    if (index === -1) index = stops.push({ place: city?.name ?? place, city, companies: [] }) - 1
    const company = `${actor?.name ?? 'Unknown'} (${ROLE_LABELS[role]?.toLowerCase()})`
    if (!stops[index].companies.includes(company)) stops[index].companies.push(company)
    return index
  }

  const connect = (from: number, to: number) => {
    if (from !== to && !legs.some(([a, b]) => a === from && b === to)) legs.push([from, to])
  }

  let supplier: number | null = null
  for (const m of movements) {
    if (m.action === ACTION.SUPPLIED) {
      supplier = visit(m.actorRole, m.actorId)
    } else if (m.action === ACTION.MANUFACTURED) {
      const producer = visit(m.actorRole, m.actorId)
      if (supplier !== null) connect(supplier, producer)
    } else if (m.action === ACTION.DISTRIBUTED || m.action === ACTION.LISTED) {
      const from = visit(m.fromRole, m.fromId)
      connect(from, visit(m.toRole, m.toId))
    }
  }
  return { stops, legs }
}
