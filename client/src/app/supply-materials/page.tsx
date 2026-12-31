'use client'

import { useState, useEffect, type ReactNode } from 'react'
import { loadWeb3, getActiveAccount, getContract } from '@/lib/web3'
import { parseTransactionError } from '@/lib/errorUtils'
import { showNotification } from '@/components/Notification'
import { DashboardSkeleton } from '@/components/dashboard/dashboard-skeleton'
import { DashboardPageShell } from '@/components/dashboard/page-shell'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/supply/notice'
import { RecallNotice } from '@/components/supply/recall-notice'
import { StageSteps } from '@/components/supply/stage-steps'
import { cn, parsePositiveInt } from '@/lib/utils'
import { loadChainData, stockUnits, type ChainData } from '@/lib/chainData'
import { ROLE, sameAddress, type ProductRow } from '@/lib/supplyChain'

type ChainContract = Awaited<ReturnType<typeof getContract>>['contract']

type StepStatus = 'done' | 'now' | 'later' | null

const STATUS_LABELS = { done: 'Done', now: 'Ready to record', later: 'Not yet' }
const SELECT_CLASS = 'h-9 rounded-md border border-input bg-card px-3 text-sm'

type StepProps = {
  number: number
  title: string
  actor: string
  description: string
  status: StepStatus
  button: string
  onSubmit: (event: React.FormEvent) => void
  /** Fields shown before the button */
  children?: ReactNode
}

function Step({ number, title, actor, description, status, button, onSubmit, children }: StepProps) {
  return (
    <li className={cn('rounded-xl border bg-card p-5', status === 'now' && 'border-primary')}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="font-semibold">
          {number}. {title}
        </h3>
        {status && (
          <p className={cn('text-sm', status === 'now' ? 'font-medium text-primary' : 'text-muted-foreground')}>
            {STATUS_LABELS[status]}
          </p>
        )}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{actor}</span>: {description}
      </p>
      <form onSubmit={onSubmit} className="mt-4 flex flex-wrap items-center gap-3">
        {children}
        <Button type="submit" variant={status === 'now' ? 'default' : 'outline'} className="px-4">
          {button}
        </Button>
      </form>
    </li>
  )
}

export default function SupplyMaterials() {
  const [currentAccount, setCurrentAccount] = useState('')
  const [loader, setLoader] = useState(true)
  const [supplyChain, setSupplyChain] = useState<ChainContract | null>(null)
  const [products, setProducts] = useState<{ [key: number]: ProductRow }>({})
  const [productId, setProductId] = useState('')
  const [chainData, setChainData] = useState<ChainData | null>(null)
  const [distributeQty, setDistributeQty] = useState('')
  const [listQty, setListQty] = useState('')
  const [listDistributorId, setListDistributorId] = useState('')
  const [soldQty, setSoldQty] = useState('')

  async function loadBlockchainData() {
    try {
      setLoader(true)
      const { contract } = await getContract()
      const account = await getActiveAccount()
      setSupplyChain(contract)
      setCurrentAccount(account)

      const loaded = await loadChainData(contract)
      setProducts(Object.fromEntries(loaded.products.map((p) => [Number(p.id), p])))
      setChainData(loaded)
      setLoader(false)
    } catch (err: unknown) {
      console.error('Error loading blockchain data:', err)
      const parsedError = parseTransactionError(err)
      showNotification(parsedError.message, 'error')
      setLoader(false)
    }
  }

  useEffect(() => {
    void loadWeb3()
    queueMicrotask(() => {
      void loadBlockchainData()
    })
  }, [])

  const handleSupplyProduct = async (event: React.FormEvent) => {
    event.preventDefault()
    const chainId = parsePositiveInt(productId)
    if (chainId === null) {
      showNotification('Choose a product first.', 'error')
      return
    }
    try {
      if (!supplyChain) {
        showNotification('Contract not ready. Refresh the page.', 'error')
        return
      }
      const account = await getActiveAccount()
      setCurrentAccount(account)
      const receipt = await supplyChain.methods.supplyProduct(chainId).send({ from: account })
      if (receipt) {
        void loadBlockchainData()
        showNotification('Supplier step recorded.', 'success')
      }
    } catch (err: unknown) {
      console.error('Transaction error:', err)
      const parsedError = parseTransactionError(err)
      showNotification(parsedError.message, 'error')
    }
  }

  const handleProcessProduct = async (event: React.FormEvent) => {
    event.preventDefault()
    const chainId = parsePositiveInt(productId)
    if (chainId === null) {
      showNotification('Choose a product first.', 'error')
      return
    }
    try {
      if (!supplyChain) {
        showNotification('Contract not ready. Refresh the page.', 'error')
        return
      }
      const account = await getActiveAccount()
      setCurrentAccount(account)
      const receipt = await supplyChain.methods.processProduct(chainId).send({ from: account })
      if (receipt) {
        void loadBlockchainData()
        showNotification('Producer step recorded.', 'success')
      }
    } catch (err: unknown) {
      console.error('Transaction error:', err)
      const parsedError = parseTransactionError(err)
      showNotification(parsedError.message, 'error')
    }
  }

  const handleDistributeProduct = async (event: React.FormEvent) => {
    event.preventDefault()
    const chainId = parsePositiveInt(productId)
    if (chainId === null) {
      showNotification('Choose a product first.', 'error')
      return
    }
    const quantity = parsePositiveInt(distributeQty)
    if (quantity === null) {
      showNotification('The quantity must be a whole number greater than zero.', 'error')
      return
    }
    try {
      if (!supplyChain) {
        showNotification('Contract not ready. Refresh the page.', 'error')
        return
      }
      const account = await getActiveAccount()
      setCurrentAccount(account)
      const receipt = await supplyChain.methods.distributeProduct(chainId, quantity).send({ from: account })
      if (receipt) {
        void loadBlockchainData()
        setDistributeQty('')
        showNotification('Distributor step recorded.', 'success')
      }
    } catch (err: unknown) {
      console.error('Transaction error:', err)
      const parsedError = parseTransactionError(err)
      showNotification(parsedError.message, 'error')
    }
  }

  const handleListForSale = async (event: React.FormEvent) => {
    event.preventDefault()
    const chainId = parsePositiveInt(productId)
    if (chainId === null) {
      showNotification('Choose a product first.', 'error')
      return
    }
    const quantity = parsePositiveInt(listQty)
    if (quantity === null) {
      showNotification('The quantity must be a whole number greater than zero.', 'error')
      return
    }
    const distributorId = parsePositiveInt(listDistributorId)
    if (distributorId === null) {
      showNotification('Choose the distributor the units come from.', 'error')
      return
    }
    try {
      if (!supplyChain) {
        showNotification('Contract not ready. Refresh the page.', 'error')
        return
      }
      const account = await getActiveAccount()
      setCurrentAccount(account)
      const receipt = await supplyChain.methods.listForSale(chainId, distributorId, quantity).send({ from: account })
      if (receipt) {
        void loadBlockchainData()
        setListQty('')
        showNotification('Seller listing recorded.', 'success')
      }
    } catch (err: unknown) {
      console.error('Transaction error:', err)
      const parsedError = parseTransactionError(err)
      showNotification(parsedError.message, 'error')
    }
  }

  const handleMarkProductSold = async (event: React.FormEvent) => {
    event.preventDefault()
    const chainId = parsePositiveInt(productId)
    if (chainId === null) {
      showNotification('Choose a product first.', 'error')
      return
    }
    const quantity = parsePositiveInt(soldQty)
    if (quantity === null) {
      showNotification('The quantity must be a whole number greater than zero.', 'error')
      return
    }
    try {
      if (!supplyChain) {
        showNotification('Contract not ready. Refresh the page.', 'error')
        return
      }
      const account = await getActiveAccount()
      setCurrentAccount(account)
      const receipt = await supplyChain.methods.markProductSold(chainId, quantity).send({ from: account })
      if (receipt) {
        void loadBlockchainData()
        setSoldQty('')
        showNotification('Sale recorded.', 'success')
      }
    } catch (err: unknown) {
      console.error('Transaction error:', err)
      const parsedError = parseTransactionError(err)
      showNotification(parsedError.message, 'error')
    }
  }

  if (loader) {
    return (
      <DashboardPageShell heading="Supply Materials" subheading="Choose a product, then record the next step with the account that has the right role.">
        <DashboardSkeleton />
      </DashboardPageShell>
    )
  }

  const selectedId = parsePositiveInt(productId)
  const unitsAt = (role: number, actorId?: number) =>
    chainData && selectedId ? stockUnits(chainData, { productId: selectedId, role, actorId }) : 0
  const distributors = chainData?.actors.filter((a) => a.role === ROLE.DISTRIBUTOR) ?? []
  const mySellerId = chainData?.actors.find(
    (a) => a.role === ROLE.SELLER && sameAddress(a.addr, currentAccount),
  )?.id
  const mySellerStock = mySellerId ? unitsAt(ROLE.SELLER, mySellerId) : 0

  const selected = selectedId ? products[selectedId] : undefined
  const stage = Number(selected?.stage)
  const atProducer = unitsAt(ROLE.PRODUCER)
  const atDistributors = unitsAt(ROLE.DISTRIBUTOR)
  const atSellers = unitsAt(ROLE.SELLER)

  const isSuspended = chainData?.actors.some((a) => a.suspended && sameAddress(a.addr, currentAccount))

  /** Steps 3 to 5 can be repeated while units remain, so they depend on the stock. */
  const statuses = ((): StepStatus[] => {
    if (!selected || selected.recall) return [null, null, null, null, null]
    const made = stage >= 2
    return [
      stage === 0 ? 'now' : 'done',
      stage === 1 ? 'now' : made ? 'done' : 'later',
      !made ? 'later' : atProducer > 0 ? 'now' : 'done',
      atDistributors > 0 ? 'now' : made && atProducer === 0 ? 'done' : 'later',
      atSellers > 0 ? 'now' : stage === 4 ? 'done' : 'later',
    ]
  })()

  return (
    <DashboardPageShell heading="Supply Materials" subheading="Choose a product, then record the next step with the account that has the right role.">
      {isSuspended && (
        <Notice title="Your account is suspended">
          <p>The contract owner has suspended it. The steps below will be refused until the owner reactivates it.</p>
        </Notice>
      )}

      <Card>
        <CardContent className="space-y-6">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <label className="flex items-center gap-3 font-medium">
              Product
              <select value={productId} onChange={(event) => setProductId(event.target.value)} className={SELECT_CLASS}>
                <option value="">Choose a product…</option>
                {Object.values(products).map((product) => (
                  <option key={product.id} value={product.id}>
                    #{product.id} {product.name}
                  </option>
                ))}
              </select>
            </label>
            {selected && (
              <p className="text-muted-foreground">
                {selected.soldQuantity} of {selected.quantity} units sold
              </p>
            )}
            {Object.keys(products).length === 0 && (
              <p className="text-muted-foreground">No products yet. Create one from Order Materials.</p>
            )}
          </div>
          {selected?.recall && <RecallNotice recall={selected.recall} />}
          {selected && <StageSteps stage={stage} />}
        </CardContent>
      </Card>

      <ol className="space-y-4">
        <Step
          number={1}
          title="Supply the materials"
          actor="Supplier"
          description="sends the raw materials to the producer."
          status={statuses[0]}
          button="Record supply"
          onSubmit={handleSupplyProduct}
        />
        <Step
          number={2}
          title="Make the product"
          actor="Producer"
          description="makes all the units ordered."
          status={statuses[1]}
          button="Record production"
          onSubmit={handleProcessProduct}
        />
        <Step
          number={3}
          title="Distribute"
          actor="Distributor"
          description="takes units from the producer. Can be repeated."
          status={statuses[2]}
          button="Record distribution"
          onSubmit={handleDistributeProduct}
        >
          <Input
            type="number"
            min={1}
            step={1}
            value={distributeQty}
            onChange={(event) => setDistributeQty(event.target.value)}
            placeholder="Units"
            aria-label="Units taken from the producer"
            className="w-28"
            required
          />
          {selected && <span className="text-sm text-muted-foreground">{atProducer} at the producer</span>}
        </Step>
        <Step
          number={4}
          title="Put on sale"
          actor="Seller"
          description="takes units from a distributor and lists them. Can be repeated."
          status={statuses[3]}
          button="List for sale"
          onSubmit={handleListForSale}
        >
          <select
            value={listDistributorId}
            onChange={(event) => setListDistributorId(event.target.value)}
            aria-label="Distributor the units come from"
            className={SELECT_CLASS}
            required
          >
            <option value="">Choose a distributor…</option>
            {distributors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
                {selected ? ` (${unitsAt(ROLE.DISTRIBUTOR, d.id)} in stock)` : ''}
              </option>
            ))}
          </select>
          <Input
            type="number"
            min={1}
            step={1}
            value={listQty}
            onChange={(event) => setListQty(event.target.value)}
            placeholder="Units"
            aria-label="Units taken from the distributor"
            className="w-28"
            required
          />
        </Step>
        <Step
          number={5}
          title="Sell"
          actor="Seller"
          description="sells units directly in the shop. Online orders are on the Customer Orders page."
          status={statuses[4]}
          button="Record sale"
          onSubmit={handleMarkProductSold}
        >
          <Input
            type="number"
            min={1}
            step={1}
            value={soldQty}
            onChange={(event) => setSoldQty(event.target.value)}
            placeholder="Units"
            aria-label="Units sold"
            className="w-28"
            required
          />
          {selected && (
            <span className="text-sm text-muted-foreground">
              {mySellerId ? `${mySellerStock} in your stock` : `${atSellers} at the sellers`}
            </span>
          )}
        </Step>
      </ol>
    </DashboardPageShell>
  )
}
