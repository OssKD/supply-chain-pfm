import type { ProductRow } from '@/lib/supplyChain'

type ProductFilterProps = {
  products: ProductRow[]
  /** Product id, or an empty string for all products */
  value: string
  onChange: (value: string) => void
}

export function ProductFilter({ products, value, onChange }: ProductFilterProps) {
  return (
    <label className="flex items-center gap-2 text-sm text-muted-foreground">
      Product
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
      >
        <option value="">All products</option>
        {products.map((p) => (
          <option key={p.id} value={p.id}>
            #{p.id} {p.name}
          </option>
        ))}
      </select>
    </label>
  )
}
