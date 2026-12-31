import { Boxes, ChartColumn, History, Home, PackageCheck, ShieldCheck, ShoppingCart, Thermometer, Truck, UserCog } from "lucide-react";

export const navGroups = [
  { title: null, items: [{ href: "/", label: "Home", icon: Home }] },
  {
    title: "Actions",
    items: [
      { href: "/register-roles", label: "Register Roles", icon: UserCog },
      { href: "/order-materials", label: "Order Materials", icon: PackageCheck },
      { href: "/supply-materials", label: "Supply Materials", icon: Truck },
      { href: "/customer-orders", label: "Customer Orders", icon: ShoppingCart },
      { href: "/sensors", label: "Temperature", icon: Thermometer },
    ],
  },
  {
    title: "Overview",
    items: [
      { href: "/track-materials", label: "Track Materials", icon: ShieldCheck },
      { href: "/stock", label: "Stock", icon: Boxes },
      { href: "/history", label: "History", icon: History },
      { href: "/dashboard", label: "Dashboard", icon: ChartColumn },
    ],
  },
];
