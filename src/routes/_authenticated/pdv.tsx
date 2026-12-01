import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { PdvDrawer } from "@/components/pdv/pdv-drawer";

export const Route = createFileRoute("/_authenticated/pdv")({
  head: () => ({ meta: [{ title: "PDV" }] }),
  component: TelaPdv,
});

function TelaPdv() {
  const navigate = useNavigate();
  return <PdvDrawer telaCheia onFechar={() => navigate({ to: "/pedidos" })} />;
}
