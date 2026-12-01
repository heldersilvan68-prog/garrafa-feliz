import { Link, useRouterState } from "@tanstack/react-router";
import { Menu, Monitor, RefreshCcw, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSidebar } from "@/components/ui/sidebar";

const atalhos = [
  { titulo: "PDV", url: "/pdv", icon: Monitor },
  { titulo: "Vendas", url: "/pedidos", icon: ShoppingCart },
  { titulo: "Vasilhames", url: "/vasilhames", icon: RefreshCcw },
] as const;

export function MobileNavigation() {
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const { setOpenMobile, openMobile } = useSidebar();
  return (
    <nav aria-label="Navegação rápida" className="mobile-navigation fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-border bg-card md:hidden">
      {atalhos.map(({ titulo, url, icon: Icon }) => (
        <Button key={url} asChild variant="ghost" className={`h-16 min-w-0 flex-col gap-1 rounded-none px-1 text-xs ${pathname === url ? "bg-accent text-accent-foreground" : "text-muted-foreground"}`}>
          <Link to={url} aria-current={pathname === url ? "page" : undefined} onClick={() => setOpenMobile(false)}>
            <Icon className="size-5 shrink-0" /><span>{titulo}</span>
          </Link>
        </Button>
      ))}
      <Button variant="ghost" className="h-16 min-w-0 flex-col gap-1 rounded-none px-1 text-xs text-muted-foreground" aria-label="Mais / Menu" aria-expanded={openMobile} onClick={() => setOpenMobile(true)}>
        <Menu className="size-5 shrink-0" /><span>Mais / Menu</span>
      </Button>
    </nav>
  );
}