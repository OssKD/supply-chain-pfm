'use client'

import { useState, type FormEvent } from 'react'
import { StatCard } from '@/components/dashboard/stat-card'
import { PriceCard } from '@/components/supply/price-card'
import { showNotification } from '@/components/Notification'
import { DashboardPageShell } from '@/components/dashboard/page-shell'
import { DashboardSkeleton } from '@/components/dashboard/dashboard-skeleton'
import { Notice } from '@/components/supply/notice'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useChainData } from '@/hooks/useChainData'
import { useSend } from '@/hooks/useSend'
import { findPrice, type ChainData } from '@/lib/chainData'
import { formatEth } from '@/lib/money'
import {
  CLAIM_DELAY_SECONDS,
  ORDER_STATUS,
  ORDER_STATUS_LABELS,
  ROLE,
  findActor,
  formatDate,
  sameAddress,
  shortAddress,
  type OrderRow,
} from '@/lib/supplyChain'
import { parsePositiveInt } from '@/lib/utils'

/** What a customer can buy: units held by an active seller, with a price, of a product that has not been recalled. */
function findOffers(data: ChainData) {
  return data.stock.flatMap((row) => {
    const product = data.products.find((p) => Number(p.id) === row.productId)
    const seller = row.role === ROLE.SELLER ? findActor(data.actors, ROLE.SELLER, row.actorId) : undefined
    const price = seller && findPrice(data, row.productId, seller.id)
    if (!product || product.recall || !seller || seller.suspended || !price) return []
    return [{ key: `${product.id}-${seller.id}`, product, seller, units: row.units, price }]
  })
}

/** Where the money of the orders is. */
function sumPayments(orders: OrderRow[]) {
  const sums = { held: 0n, sellers: 0n, brokers: 0n }
  for (const o of orders) {
    if (o.status === ORDER_STATUS.PLACED || o.status === ORDER_STATUS.SHIPPED) sums.held += o.total
    if (o.status === ORDER_STATUS.DELIVERED || o.status === ORDER_STATUS.CLOSED) {
      sums.sellers += o.total - o.commission
      sums.brokers += o.commission
    }
  }
  return sums
}

export default function CustomerOrders() {
  const { data, loading, account, reload } = useChainData()
  const [offerKey, setOfferKey] = useState('')
  const [quantity, setQuantity] = useState('')
  const [customer, setCustomer] = useState('')
  const { send, sending } = useSend(reload)
  const [now] = useState(() => Date.now() / 1000)

  const offers = data ? findOffers(data) : []
  const offer = offers.find((o) => o.key === offerKey)

  const isMine = (a: { addr: string; suspended: boolean }) => !a.suspended && sameAddress(a.addr, account)
  const broker = data?.actors.find((a) => a.role === ROLE.BROKER && isMine(a))
  const seller = data?.actors.find((a) => a.role === ROLE.SELLER && isMine(a))
  const typedUnits = parsePositiveInt(quantity)
  const total = offer && typedUnits ? offer.price * BigInt(typedUnits) : null
  const payments = sumPayments(data?.orders ?? [])

  const handleOrder = async (event: FormEvent) => {
    event.preventDefault()
    if (!offer || typedUnits === null || total === null) {
      showNotification('Choose a product and a whole number of units.', 'error')
      return
    }
    const args = [Number(offer.product.id), offer.seller.id, typedUnits]
    const sent = broker
      ? await send('proposeOrder', [...args, customer.trim()], 'Order prepared. The customer can now pay it.')
      : await send('placeOrder', args, 'Order paid. The contract keeps the money until the delivery.', total)
    if (sent) {
      setCustomer('')
      setOfferKey('')
      setQuantity('')
    }
  }

  /** Only the account whose turn it is gets a button. */
  const actionsFor = (order: OrderRow) => {
    const seller = data && findActor(data.actors, ROLE.SELLER, order.sellerId)
    const recalled = data?.products.find((p) => Number(p.id) === order.productId)?.recall
    const isCustomer = sameAddress(order.customer, account)
    const isSeller = seller ? sameAddress(seller.addr, account) : false

    if (order.status === ORDER_STATUS.PLACED && isSeller && !recalled) {
      return (
        <Button size="sm" disabled={sending} onClick={() => send('shipOrder', [order.id], 'Order shipped.')}>
          Ship
        </Button>
      )
    }
    if (order.status === ORDER_STATUS.PLACED && isCustomer) {
      return (
        <Button
          size="sm"
          variant="outline"
          disabled={sending}
          onClick={() => send('cancelOrder', [order.id], 'Order cancelled. You got your money back.')}
        >
          Cancel
        </Button>
      )
    }
    if (order.status === ORDER_STATUS.PROPOSED && isCustomer) {
      return (
        <div className="flex justify-end gap-2">
          {!recalled && (
            <Button
              size="sm"
              disabled={sending}
              onClick={() => send('payOrder', [order.id], 'Order paid. The contract keeps the money until the delivery.', order.total)}
            >
              Pay
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={sending}
            onClick={() => send('cancelOrder', [order.id], 'Proposal refused.')}
          >
            Refuse
          </Button>
        </div>
      )
    }
    if (order.status === ORDER_STATUS.SHIPPED && isCustomer) {
      return (
        <div className="flex justify-end gap-2">
          {recalled && (
            <Button size="sm" disabled={sending} onClick={() => send('cancelOrder', [order.id], 'You got your money back.')}>
              Get a refund
            </Button>
          )}
          <Button
            size="sm"
            variant={recalled ? 'outline' : 'default'}
            disabled={sending}
            onClick={() => send('confirmDelivery', [order.id], 'Delivery confirmed. The seller is paid.')}
          >
            I received it
          </Button>
        </div>
      )
    }
    if (order.status === ORDER_STATUS.SHIPPED && isSeller && !recalled && now >= order.shippedAt + CLAIM_DELAY_SECONDS) {
      return (
        <Button size="sm" disabled={sending} onClick={() => send('claimPayment', [order.id], 'Payment received.')}>
          Claim payment
        </Button>
      )
    }
    return null
  }

  const statusColor = (status: number) => {
    if (status === ORDER_STATUS.DELIVERED) return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
    if (status === ORDER_STATUS.CANCELLED || status === ORDER_STATUS.REFUNDED || status === ORDER_STATUS.CLOSED) return 'bg-muted text-foreground'
    return 'bg-accent text-accent-foreground'
  }

  return (
    <DashboardPageShell
      heading="Customer Orders"
      subheading="The customer pays the contract. The seller gets the money when the customer confirms the delivery."
    >
      {loading ? (
        <DashboardSkeleton />
      ) : !data ? (
        <p className="text-muted-foreground">The orders could not be read from the blockchain.</p>
      ) : (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard title="Held by the contract" value={formatEth(payments.held)} hint="Paid, delivery not confirmed yet" />
            <StatCard title="Paid to sellers" value={formatEth(payments.sellers)} hint="After the delivery" />
            <StatCard title="Broker commissions" value={formatEth(payments.brokers)} hint="Taken from the seller's payment" />
          </section>

          {seller && <PriceCard data={data} sellerId={seller.id} onChange={reload} />}

          <Card>
            <CardHeader>
              <CardTitle>{broker ? 'Prepare an order for a customer' : 'New order'}</CardTitle>
              <CardDescription>
                {broker
                  ? `The customer pays it from their own account. You earn ${broker.commissionPercent} % when the delivery is confirmed.`
                  : 'Any account can order. The customer needs no role.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {offers.length === 0 ? (
                <Notice title="Nothing to order yet">
                  <p>A seller must first list units on Supply Materials, then set a price on this page.</p>
                </Notice>
              ) : (
                <form onSubmit={handleOrder} className="flex flex-wrap items-end gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="order-offer">Product and seller</Label>
                    <select
                      id="order-offer"
                      value={offerKey}
                      onChange={(event) => setOfferKey(event.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm"
                      required
                    >
                      <option value="">Choose a product…</option>
                      {offers.map((o) => (
                        <option key={o.key} value={o.key}>
                          #{o.product.id} {o.product.name}, {o.seller.name}: {formatEth(o.price)} ({o.units} in stock)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="order-quantity">Units</Label>
                    <Input
                      id="order-quantity"
                      type="number"
                      min={1}
                      max={offer?.units}
                      step={1}
                      value={quantity}
                      onChange={(event) => setQuantity(event.target.value)}
                      className="w-28"
                      required
                    />
                  </div>
                  {broker && (
                    <div className="w-full max-w-md space-y-2">
                      <Label htmlFor="order-customer">Wallet address of the customer</Label>
                      <Input
                        id="order-customer"
                        name="customer-wallet"
                        autoComplete="off"
                        placeholder="0x..."
                        value={customer}
                        onChange={(event) => setCustomer(event.target.value)}
                        required
                      />
                    </div>
                  )}
                  <Button type="submit" className="px-6" disabled={sending}>
                    {sending ? 'Sending…' : broker ? 'Send to the customer' : total ? `Pay ${formatEth(total)}` : 'Order'}
                  </Button>
                  {broker && total !== null && (
                    <p className="text-sm text-muted-foreground">
                      The customer pays {formatEth(total)}. Your commission:{' '}
                      {formatEth((total * BigInt(broker.commissionPercent ?? 0)) / 100n)}.
                    </p>
                  )}
                </form>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Orders ({data.orders.length})</CardTitle>
              <CardDescription>
                Newest first. A button appears when it is your account&apos;s turn to act.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {data.orders.length === 0 ? (
                <p className="text-muted-foreground">No orders yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Order</TableHead>
                      <TableHead>Product and seller</TableHead>
                      <TableHead className="text-right">Units</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.orders.toReversed().map((order) => {
                      const product = data.products.find((p) => Number(p.id) === order.productId)
                      return (
                        <TableRow key={order.id}>
                          <TableCell>
                            <span className="font-medium">#{order.id}</span>
                            <span className="block text-xs text-muted-foreground">{formatDate(order.placedAt)}</span>
                          </TableCell>
                          <TableCell>
                            {product?.name}
                            <span className="block text-xs text-muted-foreground">
                              {findActor(data.actors, ROLE.SELLER, order.sellerId)?.name}
                            </span>
                            {product?.recall && <span className="block text-xs text-destructive">Recalled</span>}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{order.quantity}</TableCell>
                          <TableCell className="whitespace-nowrap text-right tabular-nums">
                            {formatEth(order.total)}
                            {order.brokerId > 0 && (
                              <span
                                className="block text-xs text-muted-foreground"
                                title={findActor(data.actors, ROLE.BROKER, order.brokerId)?.name}
                              >
                                Broker: {formatEth(order.commission)}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground" title={order.customer}>
                            {sameAddress(order.customer, account) ? 'You' : shortAddress(order.customer)}
                          </TableCell>
                          <TableCell>
                            <Badge className={statusColor(order.status)}>{ORDER_STATUS_LABELS[order.status]}</Badge>
                          </TableCell>
                          <TableCell className="text-right">{actionsFor(order)}</TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </DashboardPageShell>
  )
}
