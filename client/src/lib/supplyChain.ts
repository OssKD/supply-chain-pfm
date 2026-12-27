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
}

export function normalizeProduct(raw: Record<string, unknown>): ProductRow {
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
  }
}

/** Badge styles for `showStage()` labels from the contract. */
export function getStageBadgeClass(stageLabel: string): string {
  if (stageLabel.includes('Created'))
    return 'border border-blue-500/30 bg-blue-500/15 text-blue-700 dark:text-blue-300'
  if (stageLabel.includes('Processing'))
    return 'border border-yellow-500/30 bg-yellow-500/15 text-yellow-800 dark:text-yellow-300'
  if (stageLabel.includes('Transit'))
    return 'border border-purple-500/30 bg-purple-500/15 text-purple-700 dark:text-purple-300'
  if (stageLabel.includes('For Sale'))
    return 'border border-orange-500/30 bg-orange-500/15 text-orange-700 dark:text-orange-300'
  if (stageLabel.includes('Sold'))
    return 'border border-zinc-500/30 bg-zinc-500/15 text-zinc-700 dark:text-zinc-300'
  return 'border border-muted-foreground/25 bg-muted/50 text-foreground'
}

/** Labels indexed by the on-chain STAGE enum. */
export const STAGE_LABELS = ['Created', 'Processing', 'In transit', 'For sale', 'Sold'] as const

/** Values of the on-chain ROLE enum. */
export const ROLE = { NONE: 0, SUPPLIER: 1, PRODUCER: 2, DISTRIBUTOR: 3, SELLER: 4 } as const

export const ROLE_LABELS = ['Customer', 'Supplier', 'Producer', 'Distributor', 'Seller'] as const

/** Labels indexed by the on-chain ACTION enum. */
export const ACTION_LABELS = [
  'Product created',
  'Raw materials supplied',
  'Manufactured',
  'Received by distributor',
  'Listed for sale',
  'Sold to customer',
] as const

export type ActorRow = {
  id: number
  role: number
  addr: string
  name: string
  place: string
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
