import {
  ROLE,
  normalizeMovement,
  normalizeProduct,
  type ActorRow,
  type MovementRow,
  type ProductRow,
} from './supplyChain'

/** Units of one product held by one actor (rows with zero units are kept out). */
export type StockRow = { productId: number; role: number; actorId: number; units: number }

export type ChainData = {
  products: ProductRow[]
  actors: ActorRow[]
  /** Every movement of every product, oldest first */
  movements: MovementRow[]
  stock: StockRow[]
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyContract = { methods: any }

const ids = (count: unknown) => Array.from({ length: Number(count) }, (_, i) => i + 1)

export async function loadActors(contract: AnyContract): Promise<ActorRow[]> {
  const m = contract.methods
  const sources = [
    { role: ROLE.SUPPLIER, count: m.supplierCtr, get: m.SUPPLIERS },
    { role: ROLE.PRODUCER, count: m.producerCtr, get: m.PRODUCERS },
    { role: ROLE.DISTRIBUTOR, count: m.distributorCtr, get: m.DISTRIBUTORS },
    { role: ROLE.SELLER, count: m.sellerCtr, get: m.SELLERS },
  ]
  const lists = await Promise.all(
    sources.map(async ({ role, count, get }) =>
      Promise.all(
        ids(await count().call()).map(async (id) => {
          const raw = await get(id).call()
          return { id, role, addr: String(raw.addr), name: String(raw.name), place: String(raw.place) }
        }),
      ),
    ),
  )
  return lists.flat()
}

export async function loadMovements(contract: AnyContract, productId: number): Promise<MovementRow[]> {
  const raw = (await contract.methods.getHistory(productId).call()) as Record<string, unknown>[]
  return raw.map((row) => normalizeMovement(productId, row))
}

export async function loadChainData(contract: AnyContract): Promise<ChainData> {
  const productIds = ids(await contract.methods.productCtr().call())
  const [actors, products, movements] = await Promise.all([
    loadActors(contract),
    Promise.all(productIds.map(async (id) => normalizeProduct(await contract.methods.ProductStock(id).call()))),
    Promise.all(productIds.map((id) => loadMovements(contract, id))),
  ])

  const holders = actors.filter((a) => a.role !== ROLE.SUPPLIER)
  const stock = await Promise.all(
    productIds.flatMap((productId) =>
      holders.map(async (a) => ({
        productId,
        role: a.role,
        actorId: a.id,
        units: Number(await contract.methods.stockOf(productId, a.role, a.id).call()),
      })),
    ),
  )

  return {
    products,
    actors,
    movements: movements.flat().sort((a, b) => a.timestamp - b.timestamp),
    stock: stock.filter((row) => row.units > 0),
  }
}

/** Total units matching the given filters. */
export function stockUnits(
  data: ChainData,
  filter: { productId?: number; role?: number; actorId?: number },
): number {
  return data.stock
    .filter(
      (row) =>
        (filter.productId === undefined || row.productId === filter.productId) &&
        (filter.role === undefined || row.role === filter.role) &&
        (filter.actorId === undefined || row.actorId === filter.actorId),
    )
    .reduce((sum, row) => sum + row.units, 0)
}
