import * as React from "react";
import { DashboardSidebar } from "@/components/dashboard/sidebar";
import { DashboardTopNav } from "@/components/dashboard/top-navbar";

type DashboardPageShellProps = {
  children: React.ReactNode;
  heading: string;
  /** One sentence that says what the page is for */
  subheading: string;
};

export function DashboardPageShell({
  children,
  heading,
  subheading,
}: DashboardPageShellProps) {
  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <DashboardSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardTopNav />
        <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 p-4 md:p-8">
          <header>
            <h1 className="text-2xl font-semibold">{heading}</h1>
            <p className="mt-1 text-muted-foreground">{subheading}</p>
          </header>
          {children}
        </main>
      </div>
    </div>
  );
}
