import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { PdvDrawer } from "@/components/pdv/pdv-drawer";

export const Route = createFileRoute("/_authenticated/pdv")({
  head: () => ({ meta: [
    { title: "PDV — AquaERP" },
    { name: "description", content: "Realize vendas com clientes, produtos, leitura de códigos de barras e pagamentos no ponto de venda." },
    { property: "og:title", content: "PDV — AquaERP" },
    { property: "og:description", content: "Ponto de venda integrado ao estoque, clientes e caixa da distribuidora." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: TelaPdv,
});

function TelaPdv() {
  const navigate = useNavigate();
  return <PdvDrawer telaCheia onFechar={() => navigate({ to: "/pedidos" })} />;
}
