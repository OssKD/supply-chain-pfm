import {
  ACTION,
  ROLE,
  STAGE_LABELS,
  normalizeMovement,
  normalizeOrder,
  normalizeProduct,
  type ActorRow,
  type MovementRow,
  type OrderRow,
  type ProductRow,
} from './supplyChain'
import { loadTemperatures, type TemperatureLog } from './temperature'

/** Units of one product held by one actor (rows with zero units are kept out). */
export type StockRow = { productId: number; role: number; actorId: number; units: number }

/** Price of one unit in wei. Products without a price are kept out. */
export type PriceRow = { productId: number; sellerId: number; price: bigint }

export type ChainData = {
  products: ProductRow[]
  actors: ActorRow[]
  /** Every movement of every product, oldest first */
  movements: MovementRow[]
  stock: StockRow[]
  /** Customer orders, oldest first */
  orders: OrderRow[]
  prices: PriceRow[]
  /** What the IoT sensors measured, by product number */
  temperatures: Record<number, TemperatureLog>
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyContract = { methods: any }

/** Suppliers bring raw materials and brokers only connect people, so neither holds units. */
export const STOCK_ROLES: number[] = [ROLE.PRODUCER, ROLE.DISTRIBUTOR, ROLE.SELLER]

const ids = (count: unknown) => Array.from({ length: Number(count) }, (_, i) => i + 1)

export async function loadActors(contract: AnyContract): Promise<ActorRow[]> {
  const m = contract.methods
  const sources = [
    { role: ROLE.SUPPLIER, count: m.supplierCtr, get: m.SUPPLIERS },
    { role: ROLE.PRODUCER, count: m.producerCtr, get: m.PRODUCERS },
    { role: ROLE.DISTRIBUTOR, count: m.distributorCtr, get: m.DISTRIBUTORS },
    { role: ROLE.SELLER, count: m.sellerCtr, get: m.SELLERS },
    { role: ROLE.BROKER, count: m.brokerCtr, get: m.BROKERS },
  ]
  const lists = await Promise.all(
    sources.map(async ({ role, count, get }) =>
      Promise.all(
        ids(await count().call()).map(async (id) => {
          const raw = await get(id).call()
          const addr = String(raw.addr)
          const suspended = Boolean(await m.suspended(addr).call())
          const actor = { id, role, addr, name: String(raw.name), place: String(raw.place), suspended }
          if (role !== ROLE.BROKER) return actor
          return { ...actor, commissionPercent: Number(await m.commissionPercent(id).call()) }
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

export async function loadProduct(contract: AnyContract, productId: number): Promise<ProductRow> {
  const [raw, recall] = await Promise.all([
    contract.methods.ProductStock(productId).call(),
    contract.methods.RECALLS(productId).call(),
  ])
  return normalizeProduct(raw, recall)
}

export async function loadChainData(contract: AnyContract): Promise<ChainData> {
  const productIds = ids(await contract.methods.productCtr().call())
  const orderIds = ids(await contract.methods.orderCtr().call())
  const [actors, products, movements, orders, temperatures] = await Promise.all([
    loadActors(contract),
    Promise.all(productIds.map((id) => loadProduct(contract, id))),
    Promise.all(productIds.map((id) => loadMovements(contract, id))),
    Promise.all(orderIds.map(async (id) => normalizeOrder(await contract.methods.ORDERS(id).call()))),
    Promise.all(productIds.map(async (id) => [id, await loadTemperatures(contract, id)] as const)),
  ])

  const holders = actors.filter((a) => STOCK_ROLES.includes(a.role))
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

  const sellers = actors.filter((a) => a.role === ROLE.SELLER)
  const prices = await Promise.all(
    productIds.flatMap((productId) =>
      sellers.map(async ({ id: sellerId }) => ({
        productId,
        sellerId,
        price: BigInt(String(await contract.methods.priceOf(productId, sellerId).call())),
      })),
    ),
  )

  return {
    products,
    actors,
    movements: movements.flat().sort((a, b) => a.timestamp - b.timestamp),
    stock: stock.filter((row) => row.units > 0),
    orders,
    prices: prices.filter((row) => row.price > 0n),
    temperatures: Object.fromEntries(temperatures),
  }
}

export function findPrice(data: ChainData, productId: number, sellerId: number): bigint | undefined {
  return data.prices.find((row) => row.productId === productId && row.sellerId === sellerId)?.price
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

/** A seller is low on a product at this share of the units it received, or below. */
export const LOW_STOCK_PERCENT = 20

export type LowStockRow = {
  product: ProductRow
  seller: ActorRow
  /** Units the seller still holds */
  units: number
  /** Units the seller has received since the start */
  received: number
  /** Units the producer and distributors can still send */
  upstream: number
}

/** Sellers running low, emptiest first. Sold out and recalled products are left out. */
export function findLowStock(data: ChainData): LowStockRow[] {
  const soldStage = STAGE_LABELS.length - 1
  const rows = data.products
    .filter((p) => Number(p.stage) !== soldStage && !p.recall)
    .flatMap((product) => {
      const productId = Number(product.id)
      const upstream =
        stockUnits(data, { productId, role: ROLE.PRODUCER }) + stockUnits(data, { productId, role: ROLE.DISTRIBUTOR })
      return data.actors
        .filter((a) => a.role === ROLE.SELLER)
        .map((seller) => ({
          product,
          seller,
          units: stockUnits(data, { productId, role: ROLE.SELLER, actorId: seller.id }),
          received: data.movements
            .filter((m) => m.productId === productId && m.action === ACTION.LISTED && m.toId === seller.id)
            .reduce((sum, m) => sum + m.quantity, 0),
          upstream,
        }))
    })
  return rows
    .filter((row) => row.received > 0 && row.units * 100 <= row.received * LOW_STOCK_PERCENT)
    .sort((a, b) => a.units / a.received - b.units / b.received)
}
