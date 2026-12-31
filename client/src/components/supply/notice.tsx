import type { ReactNode } from 'react'

/** Tells the user what is missing before they can act on the page. */
export function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-amber-400/60 bg-amber-50 p-4 text-sm dark:bg-amber-950/40">
      <p className="font-semibold">{title}</p>
      <div className="mt-1 text-muted-foreground">{children}</div>
    </div>
  )
}
