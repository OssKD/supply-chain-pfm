import { OctagonAlert } from 'lucide-react'
import { formatDate, type ProductRow } from '@/lib/supplyChain'

/** Warning shown everywhere a recalled product appears, including the QR code page. */
export function RecallNotice({ recall }: { recall: NonNullable<ProductRow['recall']> }) {
  return (
    <div role="alert" className="flex gap-3 rounded-xl border-2 border-destructive bg-destructive/10 p-4">
      <OctagonAlert className="h-6 w-6 shrink-0 text-destructive" aria-hidden />
      <div>
        <p className="text-lg font-bold text-destructive">
          Produit rappelé <span className="font-normal">(product recalled)</span>
        </p>
        <p className="mt-1 text-sm">Do not use or sell it. Reason: {recall.reason}</p>
        <p className="mt-1 text-sm text-muted-foreground">Recalled by the producer on {formatDate(recall.timestamp)}.</p>
      </div>
    </div>
  )
}
