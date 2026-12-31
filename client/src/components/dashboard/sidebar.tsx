"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navGroups } from "@/components/dashboard/nav-items";
import { cn } from "@/lib/utils";

export function DashboardSidebar() {
  const pathname = usePathname();

  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 overflow-y-auto border-r bg-sidebar p-4 md:block">
      <p className="px-3 py-2 text-lg font-semibold">Supply Chain</p>
      <nav className="mt-4 space-y-6">
        {navGroups.map((group) => (
          <div key={group.title ?? "home"} className="space-y-1">
            {group.title && <p className="px-3 pb-1 text-sm text-muted-foreground">{group.title}</p>}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-muted",
                    isActive && "bg-accent font-medium text-accent-foreground hover:bg-accent",
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
    </aside>
  );
}

/** Same links as the sidebar, in one scrollable row for phones. */
export function MobileNav() {
  const pathname = usePathname();

  return (
    <nav className="flex gap-1 overflow-x-auto px-4 pb-2 md:hidden">
      {navGroups
        .flatMap((group) => group.items)
        .map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "shrink-0 rounded-lg px-3 py-2 text-sm",
                isActive && "bg-accent font-medium text-accent-foreground",
              )}
            >
              {item.label}
            </Link>
          );
        })}
    </nav>
  );
}
