'use client'

import { useState, type FormEvent } from 'react'
import { showNotification } from '@/components/Notification'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useSend } from '@/hooks/useSend'
import { findPrice, type ChainData } from '@/lib/chainData'
import { formatEth, parseEth } from '@/lib/money'
import { ROLE } from '@/lib/supplyChain'

type PriceCardProps = { data: ChainData; sellerId: number; onChange: () => void }

/** Lets a seller choose the price of each product in their stock. */
export function PriceCard({ data, sellerId, onChange }: PriceCardProps) {
  const [typed, setTyped] = useState<Record<string, string>>({})
  const { send, sending } = useSend(onChange)

  const products = data.products.filter(
    (p) =>
      !p.recall &&
      data.stock.some((s) => s.role === ROLE.SELLER && s.actorId === sellerId && s.productId === Number(p.id)),
  )

  const handleSave = async (event: FormEvent, productId: string) => {
    event.preventDefault()
    const price = parseEth(typed[productId] ?? '')
    if (price === null) {
      showNotification('Write a price in ETH, for example 0.01.', 'error')
      return
    }
    if (await send('setPrice', [productId, price.toString()], 'Price saved.')) {
      setTyped((prev) => ({ ...prev, [productId]: '' }))
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your prices</CardTitle>
        <CardDescription>The price of one unit. Customers can order a product once it has a price.</CardDescription>
      </CardHeader>
      <CardContent>
        {products.length === 0 ? (
          <p className="text-muted-foreground">You have no units in stock. List some on Supply Materials.</p>
        ) : (
          <ul className="divide-y">
            {products.map((p) => {
              const price = findPrice(data, Number(p.id), sellerId)
              return (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <p>
                    <span className="font-medium">
                      #{p.id} {p.name}
                    </span>
                    <span className="block text-sm text-muted-foreground">{price ? formatEth(price) : 'No price yet'}</span>
                  </p>
                  <form onSubmit={(event) => handleSave(event, p.id)} className="flex items-center gap-2">
                    <Input
                      inputMode="decimal"
                      value={typed[p.id] ?? ''}
                      onChange={(event) => setTyped((prev) => ({ ...prev, [p.id]: event.target.value }))}
                      placeholder="0.01"
                      aria-label={`Price of ${p.name} in ETH`}
                      className="w-28"
                      required
                    />
                    <span className="text-sm text-muted-foreground">ETH</span>
                    <Button type="submit" size="sm" variant="outline" disabled={sending}>
                      Save
                    </Button>
                  </form>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
