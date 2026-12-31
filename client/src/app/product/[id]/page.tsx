import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { HistoryTimeline } from '@/components/supply/history-timeline'
import { JourneyMap } from '@/components/supply/journey-map'
import { RecallNotice } from '@/components/supply/recall-notice'
import { StageBadge } from '@/components/supply/stage-badge'
import { StageSteps } from '@/components/supply/stage-steps'
import { TemperatureChart } from '@/components/supply/temperature-chart'
import { loadActors, loadMovements, loadProduct } from '@/lib/chainData'
import { getServerContract } from '@/lib/serverContract'
import { loadTemperatures } from '@/lib/temperature'
import { parsePositiveInt } from '@/lib/utils'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Product journey' }

async function loadPage(id: number, chainId?: string) {
  try {
    const contract = await getServerContract(chainId)
    if (id > Number(await contract.methods.productCtr().call())) return { status: 'missing' as const }
    const [product, actors, movements, temperatures] = await Promise.all([
      loadProduct(contract, id),
      loadActors(contract),
      loadMovements(contract, id),
      loadTemperatures(contract, id),
    ])
    return {
      status: 'ok' as const,
      product,
      actors,
      movements,
      temperatures,
    }
  } catch (err) {
    console.error('Error reading product from the blockchain:', err)
    return { status: 'offline' as const }
  }
}

/** Public page opened by the QR code. Read on the server, so the customer needs no wallet. */
export default async function ProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  /** `network` is the chain id, added to the QR code when the product is not on the local blockchain */
  searchParams: Promise<{ network?: string | string[] }>
}) {
  const id = parsePositiveInt((await params).id)
  if (id === null) notFound()

  const result = await loadPage(id, [(await searchParams).network].flat()[0])
  if (result.status === 'missing') notFound()
  if (result.status === 'offline') {
    return (
      <main className="mx-auto w-full max-w-xl p-6">
        <h1 className="text-xl font-semibold">Product information unavailable</h1>
        <p className="mt-2 text-muted-foreground">
          The blockchain cannot be reached right now. Check that the local node is running, or your internet connection for Sepolia, then reload this page.
        </p>
      </main>
    )
  }

  const { product, actors, movements, temperatures } = result
  const stage = Number(product.stage)
  return (
    <main className="mx-auto w-full max-w-xl space-y-6 p-4 sm:p-6">
      {product.recall && <RecallNotice recall={product.recall} />}
      <header className="space-y-2">
        <p className="text-sm text-muted-foreground">Product #{product.id}</p>
        <h1 className="text-2xl font-bold">{product.name}</h1>
        <p className="text-muted-foreground">{product.description}</p>
        <StageBadge stage={stage} recalled={product.recall !== null} />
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

      {/* "For sale (now)" would contradict the recall warning */}
      {!product.recall && (
        <section className="rounded-xl border bg-card p-5">
          <h2 className="mb-5 text-lg font-semibold">Where it is now</h2>
          <StageSteps stage={stage} vertical />
        </section>
      )}

      {temperatures.readings.length > 0 && (
        <section className="rounded-xl border bg-card p-5">
          <h2 className="mb-5 text-lg font-semibold">Temperature</h2>
          <TemperatureChart log={temperatures} />
        </section>
      )}

      <section className="rounded-xl border bg-card p-5">
        <h2 className="mb-5 text-lg font-semibold">Map</h2>
        <JourneyMap movements={movements} actors={actors} />
      </section>

      <section className="rounded-xl border bg-card p-5">
        <h2 className="mb-5 text-lg font-semibold">Journey</h2>
        <HistoryTimeline fullAddress movements={movements} actors={actors} />
      </section>

      <p className="text-sm text-muted-foreground">
        Read directly from the blockchain. Nobody can change a step once it is recorded.
      </p>
    </main>
  )
}
