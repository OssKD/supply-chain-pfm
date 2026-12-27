'use client'

import { useState } from 'react'
import { DashboardPageShell } from '@/components/dashboard/page-shell'
import { DashboardSkeleton } from '@/components/dashboard/dashboard-skeleton'
import { HistoryTimeline } from '@/components/supply/history-timeline'
import { ProductFilter } from '@/components/supply/product-filter'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useChainData } from '@/hooks/useChainData'

export default function HistoryPage() {
  const { data, loading } = useChainData()
  const [productId, setProductId] = useState('')

  const products = data?.products.filter((p) => !productId || p.id === productId) ?? []

  return (
    <DashboardPageShell heading="History" subheading="Who acted, when and where">
      {loading ? (
        <DashboardSkeleton />
      ) : !data || data.products.length === 0 ? (
        <p className="text-sm text-muted-foreground">No products yet. Create one from Order Materials.</p>
      ) : (
        <div className="mx-auto max-w-4xl space-y-6">
          <ProductFilter products={data.products} value={productId} onChange={setProductId} />
          {products.map((p) => (
            <Card key={p.id} className="shadow-sm">
              <CardHeader>
                <CardTitle>
                  #{p.id} {p.name}
                </CardTitle>
                <CardDescription>{p.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <HistoryTimeline
                  movements={data.movements.filter((m) => m.productId === Number(p.id))}
                  actors={data.actors}
                />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </DashboardPageShell>
  )
}
