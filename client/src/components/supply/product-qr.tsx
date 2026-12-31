'use client'

import { useEffect, useRef, useState } from 'react'
import { QRCodeCanvas } from 'qrcode.react'
import { Download, QrCode } from 'lucide-react'
import { DEFAULT_CHAIN_ID, readWalletChainId } from '@/lib/networks'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'

type ProductQrProps = { productId: number; productName: string }

const isLocalhost = (hostname: string) => ['localhost', '127.0.0.1', '[::1]'].includes(hostname)

/** QR code that opens the public page of a product (/product/<id>). */
export function ProductQr({ productId, productName }: ProductQrProps) {
  const [urls, setUrls] = useState<string[] | null>(null)
  const [baseUrl, setBaseUrl] = useState('')
  const [chainId, setChainId] = useState(DEFAULT_CHAIN_ID)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const load = async () => {
      let found = [window.location.origin]
      if (isLocalhost(window.location.hostname)) {
        try {
          const response = await fetch('/api/public-url')
          found = ((await response.json()) as { urls: string[] }).urls
        } catch (err) {
          console.error('Error reading the network address:', err)
          found = []
        }
      }
      setChainId((await readWalletChainId().catch(() => null)) ?? DEFAULT_CHAIN_ID)
      setUrls(found)
      setBaseUrl(found[0] ?? '')
    }
    void load()
  }, [])

  if (urls === null) return <p className="text-sm text-muted-foreground">Preparing QR code…</p>

  if (!baseUrl) {
    return (
      <p className="text-sm text-muted-foreground">
        This computer is not connected to a network, so a phone cannot open the product page. Connect to Wi-Fi and try
        again.
      </p>
    )
  }

  // The phone has no wallet, so the link says which blockchain to read
  const link = `${baseUrl}/product/${productId}${chainId === DEFAULT_CHAIN_ID ? '' : `?network=${chainId}`}`

  const download = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const anchor = document.createElement('a')
    anchor.href = canvas.toDataURL('image/png')
    anchor.download = `qr-product-${productId}.png`
    anchor.click()
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="rounded-lg bg-white p-3">
        <QRCodeCanvas ref={canvasRef} value={link} size={240} level="M" marginSize={2} title={`QR code of ${productName}`} />
      </div>
      <a href={link} target="_blank" rel="noreferrer" className="break-all text-center text-sm underline">
        {link}
      </a>
      {urls.length > 1 && (
        <label className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
          Network address
          <select
            value={baseUrl}
            onChange={(event) => setBaseUrl(event.target.value)}
            className="rounded-md border border-input bg-background px-2 py-1 text-foreground"
          >
            {urls.map((url) => (
              <option key={url} value={url}>
                {url}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="max-w-xs text-center text-xs text-muted-foreground">
        The phone must be on the same Wi-Fi as this computer. If the page does not open, choose another network address.
      </p>
      <Button type="button" variant="outline" size="sm" onClick={download}>
        <Download className="mr-2 h-4 w-4" />
        Download PNG
      </Button>
    </div>
  )
}

export function ProductQrDialog({ productId, productName }: ProductQrProps) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <QrCode className="mr-2 h-4 w-4" />
          QR
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{productName}</DialogTitle>
          <DialogDescription>Product #{productId}. Scan to see its full journey.</DialogDescription>
        </DialogHeader>
        <ProductQr productId={productId} productName={productName} />
      </DialogContent>
    </Dialog>
  )
}
