'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { loadWeb3, getActiveAccount, getContract } from '@/lib/web3'
import { checkIsRegisteredProducer } from '@/lib/contractUtils'
import { parseTransactionError } from '@/lib/errorUtils'
import { showNotification } from '@/components/Notification'
import { DashboardSkeleton } from '@/components/dashboard/dashboard-skeleton'
import { DashboardPageShell } from '@/components/dashboard/page-shell'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Notice } from '@/components/supply/notice'
import { StageBadge } from '@/components/supply/stage-badge'
import { ProductQrDialog } from '@/components/supply/product-qr'
import { parsePositiveInt } from '@/lib/utils'
import { loadProduct } from '@/lib/chainData'
import type { ProductRow } from '@/lib/supplyChain'

type ChainContract = Awaited<ReturnType<typeof getContract>>['contract']

export default function OrderMaterials() {
  const [currentAccount, setCurrentAccount] = useState('')
  const [loader, setLoader] = useState(true)
  const [supplyChain, setSupplyChain] = useState<ChainContract | null>(null)
  const [products, setProducts] = useState<{ [key: number]: ProductRow }>({})
  const [productName, setProductName] = useState('')
  const [productDescription, setProductDescription] = useState('')
  const [productQuantity, setProductQuantity] = useState('')
  const [isProducer, setIsProducer] = useState(false)
  const [roleCounts, setRoleCounts] = useState({
    supplier: 0,
    producer: 0,
    distributor: 0,
    seller: 0,
  })
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function loadBlockchainData() {
    try {
      setLoader(true)
      const { contract } = await getContract()
      const account = await getActiveAccount()
      setSupplyChain(contract)
      setCurrentAccount(account)

      const productCount = Number(await contract.methods.productCtr().call())
      const productsById: { [key: number]: ProductRow } = {}

      for (let i = 0; i < productCount; i++) {
        productsById[i + 1] = await loadProduct(contract, i + 1)
      }

      setProducts(productsById)

      const supplierCount = Number(await contract.methods.supplierCtr().call())
      const producerCount = Number(await contract.methods.producerCtr().call())
      const distributorCount = Number(await contract.methods.distributorCtr().call())
      const sellerCount = Number(await contract.methods.sellerCtr().call())

      setRoleCounts({
        supplier: supplierCount,
        producer: producerCount,
        distributor: distributorCount,
        seller: sellerCount,
      })

      const producerStatus = await checkIsRegisteredProducer()
      setIsProducer(producerStatus)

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

  const handleProductNameChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setProductName(event.target.value)
  }

  const handleProductDescriptionChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setProductDescription(event.target.value)
  }

  const handleCreateProduct = async (event: React.FormEvent) => {
    event.preventDefault()
    const quantity = parsePositiveInt(productQuantity)
    if (quantity === null) {
      showNotification('The quantity must be a whole number greater than zero.', 'error')
      return
    }
    setIsSubmitting(true)
    try {
      if (!supplyChain) {
        showNotification('Contract not ready. Refresh the page.', 'error')
        return
      }
      const account = await getActiveAccount()
      setCurrentAccount(account)
      const receipt = await supplyChain.methods.addProduct(productName, productDescription, quantity).send({ from: account })
      if (receipt) {
        void loadBlockchainData()
        setProductName('')
        setProductDescription('')
        setProductQuantity('')
        showNotification('Product added on chain.', 'success')
      }
    } catch (err: unknown) {
      console.error('Transaction error:', err)
      const parsedError = parseTransactionError(err)
      showNotification(parsedError.message, 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (loader) {
    return (
      <DashboardPageShell heading="Order Materials" subheading="The producer creates a product and says how many units to make.">
        <DashboardSkeleton />
      </DashboardPageShell>
    )
  }

  const missingRoles = Object.entries(roleCounts)
    .filter(([, count]) => count === 0)
    .map(([role]) => role)
  const rolesReady = missingRoles.length === 0
  const productList = Object.values(products)

  return (
    <DashboardPageShell heading="Order Materials" subheading="The producer creates a product and says how many units to make.">
      {!isProducer ? (
        <Notice title="Switch to a producer account to add a product">
          <p className="break-all">Your account {currentAccount} is not registered as a producer.</p>
        </Notice>
      ) : (
        !rolesReady && (
          <Notice title={`Still missing: ${missingRoles.join(', ')}`}>
            <p>
              All four roles are needed before the first product.{' '}
              <Link href="/register-roles" className="underline">
                Register roles
              </Link>
            </p>
          </Notice>
        )
      )}

      <Card>
        <CardHeader>
          <CardTitle>New product</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateProduct} className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="product-name">Name</Label>
                <Input id="product-name" onChange={handleProductNameChange} placeholder="TV 4K" value={productName} required disabled={isSubmitting} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="product-quantity">Units to make</Label>
                <Input
                  id="product-quantity"
                  type="number"
                  min={1}
                  step={1}
                  onChange={(event) => setProductQuantity(event.target.value)}
                  placeholder="100"
                  value={productQuantity}
                  required
                  disabled={isSubmitting}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-description">Description</Label>
              <Textarea
                id="product-description"
                onChange={handleProductDescriptionChange}
                placeholder="55 inch television"
                value={productDescription}
                required
                disabled={isSubmitting}
                rows={2}
              />
            </div>
            <Button type="submit" className="px-6" disabled={!isProducer || !rolesReady || isSubmitting}>
              {isSubmitting ? 'Adding product…' : 'Add product'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Products ({productList.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {productList.length === 0 ? (
            <p className="text-muted-foreground">No products yet. Add the first one above.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Units</TableHead>
                  <TableHead>Stage</TableHead>
                  <TableHead>QR code</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {productList.map((product) => (
                  <TableRow key={product.id}>
                    <TableCell className="font-medium">
                      #{product.id} {product.name}
                    </TableCell>
                    <TableCell className="max-w-64 truncate text-muted-foreground">{product.description}</TableCell>
                    <TableCell className="text-right tabular-nums">{product.quantity}</TableCell>
                    <TableCell>
                      <StageBadge stage={Number(product.stage)} recalled={product.recall !== null} />
                    </TableCell>
                    <TableCell>
                      <ProductQrDialog productId={Number(product.id)} productName={product.name} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </DashboardPageShell>
  )
}
