import { TriangleAlert } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { LOW_STOCK_PERCENT, findLowStock, type ChainData } from '@/lib/chainData'

/** Sellers that will soon have nothing left to sell. */
export function LowStockCard({ data }: { data: ChainData }) {
  const alerts = findLowStock(data)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Low stock</CardTitle>
        <CardDescription>Sellers with {LOW_STOCK_PERCENT}% or less of the units they received.</CardDescription>
      </CardHeader>
      <CardContent>
        {alerts.length === 0 ? (
          <p className="text-sm text-muted-foreground">No seller is running low.</p>
        ) : (
          <ul className="space-y-3">
            {alerts.map(({ product, seller, units, received, upstream }) => (
              <li
                key={`${product.id}-${seller.id}`}
                className="flex gap-3 rounded-xl border border-amber-400/60 bg-amber-50 p-4 text-sm dark:bg-amber-950/40"
              >
                <TriangleAlert className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
                <div>
                  <p className="font-semibold">
                    #{product.id} {product.name}: {units === 0 ? 'out of stock' : `${units} of ${received} units left`}
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    {seller.name}, {seller.place}.{' '}
                    {upstream > 0
                      ? `${upstream} more units are available from the producer or distributors.`
                      : 'The producer and distributors have none left.'}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
