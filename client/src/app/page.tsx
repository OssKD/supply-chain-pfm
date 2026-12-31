"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { DashboardPageShell } from "@/components/dashboard/page-shell";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { StatCard } from "@/components/dashboard/stat-card";
import { StageSteps } from "@/components/supply/stage-steps";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useChainData } from "@/hooks/useChainData";
import { STAGE_LABELS } from "@/lib/supplyChain";

const actions = [
  { path: "/register-roles", title: "1. Register Roles", description: "Add the suppliers, producers, distributors and sellers." },
  { path: "/order-materials", title: "2. Order Materials", description: "The producer creates a product and its quantity." },
  { path: "/supply-materials", title: "3. Supply Materials", description: "Each actor records their step, from supply to sale." },
  { path: "/customer-orders", title: "4. Customer Orders", description: "A customer or a broker orders. The money is released on delivery." },
  { path: "/sensors", title: "5. Temperature", description: "Sensors record the temperature of a product." },
  { path: "/track-materials", title: "6. Track Materials", description: "See where a product is and who handled it." },
];

export default function Home() {
  const { data, loading } = useChainData();

  const products = data?.products ?? [];
  const counts = STAGE_LABELS.map((_, stage) => products.filter((p) => Number(p.stage) === stage).length);
  const sold = counts[counts.length - 1];

  return (
    <DashboardPageShell heading="Home" subheading="Follow each product from the factory to the customer. Every step is saved on the blockchain.">
      {loading ? (
        <DashboardSkeleton />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>How it works</CardTitle>
              <CardDescription>A product goes through five stages, in this order.</CardDescription>
            </CardHeader>
            <CardContent>
              <StageSteps counts={counts} />
            </CardContent>
          </Card>

          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard title="Products" value={String(products.length)} hint="Saved on the blockchain" />
            <StatCard title="Participants" value={String(data?.actors.length ?? 0)} hint="Companies with a role" />
            <StatCard title="Products sold" value={String(sold)} hint="With every unit sold" />
          </section>

          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {actions.map((action) => (
              <Link
                key={action.path}
                href={action.path}
                className="flex items-center justify-between gap-4 rounded-xl border bg-card p-5 hover:border-primary"
              >
                <span>
                  <span className="block font-medium">{action.title}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{action.description}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-primary" />
              </Link>
            ))}
          </section>
        </>
      )}
    </DashboardPageShell>
  );
}
