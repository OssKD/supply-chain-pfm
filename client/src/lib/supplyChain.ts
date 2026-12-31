/** Shape returned by `ProductStock` after normalization (ABI camelCase + legacy aliases). */
export type ProductRow = {
  id: string
  name: string
  description: string
  supplierId: string
  producerId: string
  distributorId: string
  sellerId: string
  /** STAGE enum index from chain: 0 Created … 4 Sold */
  stage: string
  /** Units ordered / manufactured */
  quantity: number
  /** Units sold to final customers */
  soldQuantity: number
  /** Set when the producer has recalled the product */
  recall: { reason: string; timestamp: number } | null
}

/** `rawRecall` is the answer of `RECALLS`. Its timestamp is 0 when the product has not been recalled. */
export function normalizeProduct(raw: Record<string, unknown>, rawRecall: Record<string, unknown>): ProductRow {
  const recalledAt = Number(rawRecall.timestamp)
  const num = (v: unknown) => String(v ?? '0')
  return {
    id: num(raw.id),
    name: String(raw.name ?? ''),
    description: String(raw.description ?? ''),
    supplierId: num(raw.supplierId ?? raw.RMSid),
    producerId: num(raw.producerId ?? raw.MANid),
    distributorId: num(raw.distributorId ?? raw.DISid),
    sellerId: num(raw.sellerId ?? raw.RETid),
    stage: num(raw.stage),
    quantity: Number(raw.quantity ?? 0),
    soldQuantity: Number(raw.soldQuantity ?? 0),
    recall: recalledAt > 0 ? { reason: String(rawRecall.reason), timestamp: recalledAt } : null,
  }
}

/** Labels indexed by the on-chain STAGE enum. */
export const STAGE_LABELS = ['Created', 'Processing', 'In transit', 'For sale', 'Sold'] as const

/** What happens at each stage, in the same order as STAGE_LABELS. */
export const STAGE_HINTS = [
  'The producer has ordered it',
  'The supplier has sent the materials',
  'The producer has made the units',
  'Distributors and sellers have units',
  'The seller has sold every unit',
] as const

/** Values of the on-chain ROLE enum. */
export const ROLE = { NONE: 0, SUPPLIER: 1, PRODUCER: 2, DISTRIBUTOR: 3, SELLER: 4, BROKER: 5 } as const

export const ROLE_LABELS = ['Customer', 'Supplier', 'Producer', 'Distributor', 'Seller', 'Broker'] as const

/** Values of the on-chain ACTION enum. */
export const ACTION = {
  CREATED: 0,
  SUPPLIED: 1,
  MANUFACTURED: 2,
  DISTRIBUTED: 3,
  LISTED: 4,
  SOLD: 5,
  SHIPPED: 6,
  DELIVERED: 7,
  RECALLED: 8,
} as const

/** Labels indexed by the on-chain ACTION enum. */
export const ACTION_LABELS = [
  'Product created',
  'Raw materials supplied',
  'Manufactured',
  'Received by distributor',
  'Listed for sale',
  'Sold to customer',
  'Order shipped to customer',
  'Delivery confirmed',
  'Product recalled',
] as const

export type ActorRow = {
  id: number
  role: number
  addr: string
  name: string
  place: string
  /** The owner has suspended this account: it keeps its history but cannot act */
  suspended: boolean
  /** Percent of each order the broker prepared. Only set for brokers. */
  commissionPercent?: number
}

/** Values of the on-chain ORDER_STATUS enum. */
export const ORDER_STATUS = { PLACED: 0, SHIPPED: 1, DELIVERED: 2, CANCELLED: 3, PROPOSED: 4, REFUNDED: 5, CLOSED: 6 } as const

/** After this delay without an answer from the customer, the seller can claim the payment (CLAIM_DELAY). */
export const CLAIM_DELAY_SECONDS = 14 * 24 * 3600

/** Labels indexed by the on-chain ORDER_STATUS enum. */
export const ORDER_STATUS_LABELS = ['Waiting for the seller', 'Shipped', 'Delivered', 'Cancelled', 'Waiting for payment', 'Refunded', 'Closed'] as const

export type OrderRow = {
  id: number
  productId: number
  sellerId: number
  /** Wallet address: customers have no role and no name on the blockchain */
  customer: string
  quantity: number
  status: number
  placedAt: number
  shippedAt: number
  /** Wei paid by the customer */
  total: bigint
  /** 0 when the customer ordered without a broker */
  brokerId: number
  /** Wei of `total` that go to the broker */
  commission: bigint
}

export function normalizeOrder(raw: Record<string, unknown>): OrderRow {
  return {
    id: Number(raw.id),
    productId: Number(raw.productId),
    sellerId: Number(raw.sellerId),
    customer: String(raw.customer),
    quantity: Number(raw.quantity),
    status: Number(raw.status),
    placedAt: Number(raw.placedAt),
    shippedAt: Number(raw.shippedAt),
    total: BigInt(String(raw.total)),
    brokerId: Number(raw.brokerId),
    commission: BigInt(String(raw.commission)),
  }
}

export type MovementRow = {
  productId: number
  action: number
  actor: string
  actorRole: number
  actorId: number
  fromRole: number
  fromId: number
  toRole: number
  toId: number
  quantity: number
  /** Unix time in seconds, taken from the block */
  timestamp: number
}

export function normalizeMovement(productId: number, raw: Record<string, unknown>): MovementRow {
  return {
    productId,
    action: Number(raw.action),
    actor: String(raw.actor),
    actorRole: Number(raw.actorRole),
    actorId: Number(raw.actorId),
    fromRole: Number(raw.fromRole),
    fromId: Number(raw.fromId),
    toRole: Number(raw.toRole),
    toId: Number(raw.toId),
    quantity: Number(raw.quantity),
    timestamp: Number(raw.timestamp),
  }
}

export function findActor(actors: ActorRow[], role: number, id: number): ActorRow | undefined {
  return actors.find((a) => a.role === role && a.id === id)
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp * 1000).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
}

export function sameAddress(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase()
}

/** 0x1234…abcd */
export function shortAddress(address: string): string {
  return address.length > 12 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address
}
