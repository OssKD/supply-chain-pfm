import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { HistoryTimeline } from '@/components/supply/history-timeline'
import { Badge } from '@/components/ui/badge'
import { loadActors, loadMovements } from '@/lib/chainData'
import { getServerContract } from '@/lib/serverContract'
import { getStageBadgeClass, normalizeProduct } from '@/lib/supplyChain'
import { parsePositiveInt } from '@/lib/utils'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Product journey' }

async function loadProduct(id: number) {
  try {
    const contract = await getServerContract()
    if (id > Number(await contract.methods.productCtr().call())) return { status: 'missing' as const }
    const [raw, stage, actors, movements] = await Promise.all([
      contract.methods.ProductStock(id).call(),
      contract.methods.showStage(id).call(),
      loadActors(contract),
      loadMovements(contract, id),
    ])
    return {
      status: 'ok' as const,
      product: normalizeProduct(raw as unknown as Record<string, unknown>),
      stage: String(stage),
      actors,
      movements,
    }
  } catch (err) {
    console.error('Error reading product from the blockchain:', err)
    return { status: 'offline' as const }
  }
}

/** Public page opened by the QR code. Read on the server, so the customer needs no wallet. */
export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const id = parsePositiveInt((await params).id)
  if (id === null) notFound()

  const result = await loadProduct(id)
  if (result.status === 'missing') notFound()
  if (result.status === 'offline') {
    return (
      <main className="mx-auto w-full max-w-xl p-6">
        <h1 className="text-xl font-semibold">Product information unavailable</h1>
        <p className="mt-2 text-muted-foreground">
          The blockchain cannot be reached right now. Check that the local node is running, then reload this page.
        </p>
      </main>
    )
  }

  const { product, stage, actors, movements } = result
  return (
    <main className="mx-auto w-full max-w-xl space-y-6 p-4 sm:p-6">
      <header className="space-y-2">
        <p className="text-sm text-muted-foreground">Product #{product.id}</p>
        <h1 className="text-2xl font-bold">{product.name}</h1>
        <p className="text-muted-foreground">{product.description}</p>
        <Badge className={getStageBadgeClass(stage)}>{stage}</Badge>
      </header>

      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border bg-card p-4">
          <dt className="text-sm text-muted-foreground">Units in the batch</dt>
          <dd className="text-xl font-semibold">{product.quantity}</dd>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <dt className="text-sm text-muted-foreground">Units sold</dt>
          <dd className="text-xl font-semibold">{product.soldQuantity}</dd>
        </div>
      </dl>

      <section className="rounded-xl border bg-card p-5">
        <h2 className="mb-5 text-lg font-semibold">Journey</h2>
        <HistoryTimeline movements={movements} actors={actors} />
      </section>

      <p className="text-xs text-muted-foreground">
        Read directly from the SupplyChain smart contract. Recorded steps cannot be modified.
      </p>
    </main>
  )
}
