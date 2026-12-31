'use client'

import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { showNotification } from '@/components/Notification'
import { DashboardPageShell } from '@/components/dashboard/page-shell'
import { DashboardSkeleton } from '@/components/dashboard/dashboard-skeleton'
import { HistoryTimeline } from '@/components/supply/history-timeline'
import { JourneyMap } from '@/components/supply/journey-map'
import { ProductQr, ProductQrDialog } from '@/components/supply/product-qr'
import { RecallCard } from '@/components/supply/recall-card'
import { RecallNotice } from '@/components/supply/recall-notice'
import { StageBadge } from '@/components/supply/stage-badge'
import { TemperatureChart } from '@/components/supply/temperature-chart'
import { StageSteps } from '@/components/supply/stage-steps'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useChainData } from '@/hooks/useChainData'
import type { ChainData } from '@/lib/chainData'
import type { ProductRow } from '@/lib/supplyChain'
import { parsePositiveInt } from '@/lib/utils'

type ProductDetailsProps = { product: ProductRow; data: ChainData; account: string; onChange: () => void }

function ProductDetails({ product, data, account, onChange }: ProductDetailsProps) {
  const id = Number(product.id)
  const temperatures = data.temperatures[id]
  const movements = data.movements.filter((m) => m.productId === id)
  return (
    <>
      {product.recall && <RecallNotice recall={product.recall} />}

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">
            #{product.id} {product.name}
          </CardTitle>
          <CardDescription>
            {product.description}. {product.soldQuantity} of {product.quantity} units sold.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <StageSteps stage={Number(product.stage)} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Map</CardTitle>
          <CardDescription>The cities the product went through, in order.</CardDescription>
        </CardHeader>
        <CardContent>
          <JourneyMap movements={movements} actors={data.actors} />
        </CardContent>
      </Card>

      {temperatures.readings.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Temperature</CardTitle>
            <CardDescription>Recorded by the sensors, oldest first.</CardDescription>
          </CardHeader>
          <CardContent>
            <TemperatureChart log={temperatures} />
          </CardContent>
        </Card>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <Card>
          <CardHeader>
            <CardTitle>Journey</CardTitle>
            <CardDescription>Who did what, oldest first.</CardDescription>
          </CardHeader>
          <CardContent>
            <HistoryTimeline movements={movements} actors={data.actors} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>QR code</CardTitle>
            <CardDescription>The customer scans it to see this journey.</CardDescription>
          </CardHeader>
          <CardContent>
            <ProductQr productId={id} productName={product.name} />
          </CardContent>
        </Card>
      </div>

      <RecallCard product={product} actors={data.actors} account={account} onRecalled={onChange} />
    </>
  )
}

export default function TrackMaterials() {
  const { data, loading, account, reload } = useChainData()
  const [productIdInput, setProductIdInput] = useState('')
  const [trackedId, setTrackedId] = useState<string | null>(null)

  const tracked = data?.products.find((p) => p.id === trackedId)

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    const id = parsePositiveInt(productIdInput)
    const product = data?.products.find((p) => Number(p.id) === id)
    if (!product) {
      showNotification('No product has this number.', 'error')
      return
    }
    setTrackedId(product.id)
  }

  return (
    <DashboardPageShell heading="Track Materials" subheading="See where a product is and who handled it.">
      {loading ? (
        <DashboardSkeleton />
      ) : !data || data.products.length === 0 ? (
        <p className="text-muted-foreground">No products yet. Create one from Order Materials.</p>
      ) : tracked ? (
        <>
          <Button
            variant="outline"
            onClick={() => {
              setTrackedId(null)
              setProductIdInput('')
            }}
          >
            <ArrowLeft />
            All products
          </Button>
          <ProductDetails product={tracked} data={data} account={account} onChange={reload} />
        </>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Choose a product</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <form onSubmit={handleSubmit} className="flex max-w-sm gap-3">
              <Input
                inputMode="numeric"
                value={productIdInput}
                onChange={(event) => setProductIdInput(event.target.value)}
                placeholder="Product number, for example 1"
                aria-label="Product number"
                required
              />
              <Button type="submit" className="px-4">
                Track
              </Button>
            </form>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Stage</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.products.map((product) => (
                  <TableRow key={product.id}>
                    <TableCell className="font-medium">
                      #{product.id} {product.name}
                    </TableCell>
                    <TableCell className="max-w-64 truncate text-muted-foreground">{product.description}</TableCell>
                    <TableCell>
                      <StageBadge stage={Number(product.stage)} recalled={product.recall !== null} />
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-2">
                        <Button size="sm" onClick={() => setTrackedId(product.id)}>
                          See the journey
                        </Button>
                        <ProductQrDialog productId={Number(product.id)} productName={product.name} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </DashboardPageShell>
  )
}
