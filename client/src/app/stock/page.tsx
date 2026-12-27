'use client'

import { useState } from 'react'
import { DashboardPageShell } from '@/components/dashboard/page-shell'
import { DashboardSkeleton } from '@/components/dashboard/dashboard-skeleton'
import { MovementsTable } from '@/components/supply/movements-table'
import { ProductFilter } from '@/components/supply/product-filter'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useChainData } from '@/hooks/useChainData'
import { stockUnits } from '@/lib/chainData'
import { ROLE, ROLE_LABELS } from '@/lib/supplyChain'

export default function StockPage() {
  const { data, loading } = useChainData()
  const [productId, setProductId] = useState('')

  const products = data?.products.filter((p) => !productId || p.id === productId) ?? []
  const holders = data?.actors.filter((a) => a.role !== ROLE.SUPPLIER) ?? []
  const movements =
    data?.movements.filter((m) => m.quantity > 0 && (!productId || m.productId === Number(productId))) ?? []

  return (
    <DashboardPageShell heading="Stock" subheading="Units held by each actor">
      {loading ? (
        <DashboardSkeleton />
      ) : !data || data.products.length === 0 ? (
        <p className="text-sm text-muted-foreground">No products yet. Create one from Order Materials.</p>
      ) : (
        <div className="mx-auto max-w-6xl space-y-6">
          <ProductFilter products={data.products} value={productId} onChange={setProductId} />

          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle>Current stock</CardTitle>
              <CardDescription>The contract refuses any movement larger than these numbers.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Actor</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Place</TableHead>
                    {products.map((p) => (
                      <TableHead key={p.id} className="text-right">
                        #{p.id} {p.name}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {holders.map((a) => (
                    <TableRow key={`${a.role}-${a.id}`}>
                      <TableCell className="font-medium">{a.name}</TableCell>
                      <TableCell>{ROLE_LABELS[a.role]}</TableCell>
                      <TableCell>{a.place}</TableCell>
                      {products.map((p) => (
                        <TableCell key={p.id} className="text-right tabular-nums">
                          {stockUnits(data, { productId: Number(p.id), role: a.role, actorId: a.id })}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                  <TableRow className="font-semibold">
                    <TableCell colSpan={3}>Sold to customers</TableCell>
                    {products.map((p) => (
                      <TableCell key={p.id} className="text-right tabular-nums">
                        {p.soldQuantity}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle>Stock movements</CardTitle>
              <CardDescription>Newest first.</CardDescription>
            </CardHeader>
            <CardContent>
              {movements.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No units have been manufactured yet. Run steps 1 and 2 on Supply Materials.
                </p>
              ) : (
                <MovementsTable movements={movements.toReversed()} actors={data.actors} products={data.products} />
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </DashboardPageShell>
  )
}
