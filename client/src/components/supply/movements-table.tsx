import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  ACTION_LABELS,
  ROLE,
  ROLE_LABELS,
  findActor,
  formatDate,
  type ActorRow,
  type MovementRow,
  type ProductRow,
} from '@/lib/supplyChain'

type MovementsTableProps = { movements: MovementRow[]; actors: ActorRow[]; products: ProductRow[] }

/** Stock movements: units going from one actor to the next. */
export function MovementsTable({ movements, actors, products }: MovementsTableProps) {
  const place = (m: MovementRow, side: 'from' | 'to') => {
    const role = side === 'from' ? m.fromRole : m.toRole
    if (role === ROLE.NONE) return side === 'from' ? 'New units' : ROLE_LABELS[ROLE.NONE]
    return findActor(actors, role, side === 'from' ? m.fromId : m.toId)?.name ?? 'Unknown'
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Date</TableHead>
          <TableHead>Product</TableHead>
          <TableHead>Movement</TableHead>
          <TableHead>From</TableHead>
          <TableHead>To</TableHead>
          <TableHead className="text-right">Units</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {movements.map((m, index) => (
          <TableRow key={index}>
            <TableCell className="whitespace-nowrap">{formatDate(m.timestamp)}</TableCell>
            <TableCell>
              #{m.productId} {products.find((p) => Number(p.id) === m.productId)?.name}
            </TableCell>
            <TableCell>{ACTION_LABELS[m.action]}</TableCell>
            <TableCell>{place(m, 'from')}</TableCell>
            <TableCell>{place(m, 'to')}</TableCell>
            <TableCell className="text-right tabular-nums">{m.quantity}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
