import { MobileNav } from "@/components/dashboard/sidebar";
import { ThemeToggle } from "@/components/dashboard/theme-toggle";
import { WalletStatus } from "@/components/dashboard/wallet-status";

export function DashboardTopNav() {
  return (
    <header className="sticky top-0 z-20 border-b bg-sidebar">
      <div className="flex h-14 items-center justify-end gap-3 px-4 md:px-8">
        <p className="mr-auto shrink-0 font-semibold md:hidden">Supply Chain</p>
        <WalletStatus />
        <ThemeToggle />
      </div>
      <MobileNav />
    </header>
  );
}
