'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { DashboardPageShell } from '@/components/dashboard/page-shell'
import { DashboardSkeleton } from '@/components/dashboard/dashboard-skeleton'
import { StatCard } from '@/components/dashboard/stat-card'
import { LowStockCard } from '@/components/supply/low-stock-card'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useChainData } from '@/hooks/useChainData'
import { stockUnits, type ChainData } from '@/lib/chainData'
import { ACTION, ROLE, STAGE_LABELS } from '@/lib/supplyChain'

const DAYS_SHOWN = 7

const LOCATIONS = [
  { label: 'Producer', color: 'var(--viz-1)', role: ROLE.PRODUCER },
  { label: 'Distributor', color: 'var(--viz-2)', role: ROLE.DISTRIBUTOR },
  { label: 'Seller', color: 'var(--viz-3)', role: ROLE.SELLER },
  { label: 'Sold', color: 'var(--viz-4)', role: null },
]

/** Hover / keyboard-focus label attached to a chart mark. */
function MarkTooltip({ children }: { children: ReactNode }) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md group-hover:block group-focus-visible:block"
    >
      {children}
    </span>
  )
}

function StageChart({ data }: { data: ChainData }) {
  const counts = STAGE_LABELS.map((_, stage) => data.products.filter((p) => Number(p.stage) === stage).length)
  const max = Math.max(...counts, 1)
  return (
    <ul className="space-y-3">
      {STAGE_LABELS.map((label, stage) => (
        <li
          key={label}
          tabIndex={0}
          className="group grid grid-cols-[6rem_1fr] items-center gap-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="text-muted-foreground">{label}</span>
          <span className="flex items-center gap-2">
            <span className="relative h-5 rounded-r" style={{ width: `${(counts[stage] / max) * 88}%`, background: 'var(--viz-1)' }}>
              <MarkTooltip>
                {label}: {counts[stage]} of {data.products.length} products
              </MarkTooltip>
            </span>
            <span className="tabular-nums">{counts[stage]}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

function SalesChart({ data }: { data: ChainData }) {
  const days = Array.from({ length: DAYS_SHOWN }, (_, i) => {
    const day = new Date()
    day.setDate(day.getDate() - (DAYS_SHOWN - 1 - i))
    return day
  })
  const units = days.map((day) =>
    data.movements
      .filter((m) => (m.action === ACTION.SOLD || m.action === ACTION.SHIPPED) && new Date(m.timestamp * 1000).toDateString() === day.toDateString())
      .reduce((sum, m) => sum + m.quantity, 0),
  )
  const max = Math.max(...units, 1)
  return (
    <ul className="grid h-48 gap-2" style={{ gridTemplateColumns: `repeat(${DAYS_SHOWN}, 1fr)` }}>
      {days.map((day, i) => {
        const label = day.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
        return (
          <li
            key={label}
            tabIndex={0}
            className="group flex flex-col items-center text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex w-full flex-1 flex-col items-center justify-end border-b">
              {units[i] > 0 && <span className="mb-1 tabular-nums">{units[i]}</span>}
              <span className="relative w-full max-w-6 rounded-t" style={{ height: `${(units[i] / max) * 80}%`, background: 'var(--viz-1)' }}>
                <MarkTooltip>
                  {label}: {units[i]} units sold
                </MarkTooltip>
              </span>
            </span>
            <span className="mt-2 text-muted-foreground">{label}</span>
          </li>
        )
      })}
    </ul>
  )
}

function LocationChart({ data }: { data: ChainData }) {
  return (
    <div className="space-y-5">
      <ul className="flex flex-wrap gap-4 text-sm text-muted-foreground">
        {LOCATIONS.map((l) => (
          <li key={l.label} className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm" style={{ background: l.color }} />
            {l.label}
          </li>
        ))}
      </ul>
      {data.products.map((p) => {
        const parts = LOCATIONS.map((l) => ({
          ...l,
          units: l.role === null ? p.soldQuantity : stockUnits(data, { productId: Number(p.id), role: l.role }),
        }))
        const manufactured = parts.some((part) => part.units > 0)
        return (
          <div key={p.id}>
            <div className="mb-1 flex flex-wrap justify-between gap-x-4 text-sm">
              <span className="font-medium">
                #{p.id} {p.name}
                {p.recall && <span className="text-destructive"> (recalled)</span>}
              </span>
              <span className="text-muted-foreground">
                {manufactured
                  ? parts.map((part) => `${part.label} ${part.units}`).join(' · ')
                  : `${p.quantity} units ordered, not made yet`}
              </span>
            </div>
            <div className="flex h-4 gap-0.5">
              {manufactured ? (
                parts
                  .filter((part) => part.units > 0)
                  .map((part) => (
                    <span
                      key={part.label}
                      tabIndex={0}
                      className="group relative rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      style={{ flexGrow: part.units, flexBasis: 0, background: part.color }}
                    >
                      <MarkTooltip>
                        {part.label}: {part.units} of {p.quantity} units
                      </MarkTooltip>
                    </span>
                  ))
              ) : (
                <span className="flex-1 rounded-sm bg-muted" />
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default function DashboardPage() {
  const { data, loading } = useChainData()

  const inStock = data ? stockUnits(data, {}) : 0
  const sold = data?.products.reduce((sum, p) => sum + p.soldQuantity, 0) ?? 0

  return (
    <DashboardPageShell heading="Dashboard" subheading="The numbers of the whole supply chain, read from the blockchain.">
      {loading ? (
        <DashboardSkeleton />
      ) : !data || data.products.length === 0 ? (
        <p className="text-muted-foreground">No products yet. Create one from Order Materials.</p>
      ) : (
        <div className="space-y-6">
          <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard title="Products" value={String(data.products.length)} hint="Saved on the blockchain" />
            <StatCard title="Units made" value={String(inStock + sold)} hint="In stock and sold" />
            <StatCard title="Units in stock" value={String(inStock)} hint="Not sold yet" />
            <StatCard title="Units sold" value={String(sold)} hint="To customers" />
          </section>

          <LowStockCard data={data} />

          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Products by stage</CardTitle>
                <CardDescription>Number of products at each stage</CardDescription>
              </CardHeader>
              <CardContent>
                <StageChart data={data} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Units sold per day</CardTitle>
                <CardDescription>Last {DAYS_SHOWN} days</CardDescription>
              </CardHeader>
              <CardContent>
                <SalesChart data={data} />
              </CardContent>
            </Card>
          </section>

          <Card>
            <CardHeader>
              <CardTitle>Where the units are</CardTitle>
              <CardDescription>
                Who holds the units of each product.{' '}
                <Link href="/stock" className="underline">
                  See the stock table
                </Link>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <LocationChart data={data} />
            </CardContent>
          </Card>
        </div>
      )}
    </DashboardPageShell>
  )
}
