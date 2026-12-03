import { createFileRoute } from "@tanstack/react-router";
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  Bike,
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Pencil,
  BadgeDollarSign,
  Plus,
  Search,
  Truck,
  XCircle,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { PdvDrawer } from "@/components/pdv/pdv-drawer";
import { BaixaFiadoDialog } from "@/components/pedidos/baixa-fiado-dialog";
import { CancelarPedidoDialog } from "@/components/pedidos/cancelar-pedido-dialog";
import { ExcluirPedidoDialog } from "@/components/pedidos/excluir-pedido-dialog";
import { DetalhesPedidoDialog } from "@/components/pedidos/detalhes-pedido-dialog";
import { EditarPedidoDialog } from "@/components/pedidos/editar-pedido-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FiltroPeriodo } from "@/components/filtro-periodo";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePedidos } from "@/context/pedidos";
import { useEstoque } from "@/context/estoque";
import { useClientes } from "@/context/clientes";
import { usePeriodo } from "@/hooks/use-periodo";
import { dentroFaixa } from "@/lib/periodo";
import { brl } from "@/lib/erp";
import { agruparVendas, indexarBuscaVendas, pesquisarVendas, type FiltroFormaVenda } from "@/lib/pedidos-listagem";

import {
  STATUS_PEDIDO_LABEL,
  acaoStatusLabel,
  fiadoEmAberto,
  proximoStatus,
  reciboWhatsApp,
  resumoItens,
  rotuloPagamento,
  tempoDecorrido,
  type Pedido,
  type StatusPedido,
} from "@/lib/pedidos";

export const Route = createFileRoute("/_authenticated/pedidos")({
  head: () => ({
    meta: [
      { title: "Vendas · AquaERP" },
      {
        name: "description",
        content:
          "PDV express e painel de pedidos: crie vendas rápidas, controle vasilhames retornáveis, pagamentos e entregas.",
      },
      { property: "og:title", content: "Vendas · AquaERP" },
      {
        property: "og:description",
        content:
          "Crie vendas em segundos, atribua entregadores e acompanhe o status de cada pedido.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PedidosPage,
});

type Filtro = "todos" | StatusPedido | "por-forma";
type FiltroForma = FiltroFormaVenda;
type AcaoPedido = "detalhes" | "editar" | "cancelar" | "excluir" | "baixa";

const STATUS_BADGE: Record<StatusPedido, "default" | "secondary" | "destructive" | "outline"> = {
  pendente: "secondary",
  "em-rota": "default",
  concluido: "outline",
  cancelado: "destructive",
};

const PedidoCard = memo(function PedidoCard({ pedido, produtos, onAcao, onAvancar }: {
  pedido: Pedido;
  produtos: ReturnType<typeof useEstoque>["produtos"];
  onAcao: (pedido: Pedido, acao: AcaoPedido, origem: HTMLElement) => void;
  onAvancar: (pedido: Pedido, status: StatusPedido) => void;
}) {
  const avancar = proximoStatus(pedido.status);

  return (
    <Card>
        <CardHeader
          role="button"
          tabIndex={0}
          onClick={(evento) => onAcao(pedido, "detalhes", evento.currentTarget)}
          onKeyDown={(evento) => {
            if (evento.key !== "Enter" && evento.key !== " ") return;
            evento.preventDefault();
            evento.stopPropagation();
            onAcao(pedido, "detalhes", evento.currentTarget);
          }}
          className="flex cursor-pointer flex-row flex-wrap items-start justify-between gap-2 pb-3 transition-colors hover:bg-muted/40"
        >
        <div className="min-w-0">
          <CardTitle className="text-base">
            #{pedido.numero} · {pedido.clienteNome}
          </CardTitle>
          <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="size-3.5 shrink-0" />
            <span className="truncate">
              {pedido.enderecoEntrega}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={STATUS_BADGE[pedido.status]}>{STATUS_PEDIDO_LABEL[pedido.status]}</Badge>
          <Badge variant={pedido.pago ? "outline" : "destructive"}>
            {pedido.pago ? rotuloPagamento(pedido) : "Fiado em aberto"}
          </Badge>
        </div>
        </CardHeader>
      <CardContent className="flex flex-col gap-3">
          <p onClick={(evento) => onAcao(pedido, "detalhes", evento.currentTarget)} className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">
             {resumoItens(pedido.itens, produtos)}
          </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Bike className="size-3.5" /> {pedido.entregador}
          </span>
          <span className="flex items-center gap-1">
            <Clock className="size-3.5 shrink-0" />
            <time dateTime={pedido.criadoEm}>
              {new Date(pedido.criadoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
            </time>
            <span>· há {tempoDecorrido(pedido.criadoEm)}</span>
          </span>
          {pedido.vaziosRecolhidos > 0 && <span>{pedido.vaziosRecolhidos} vazios recolhidos</span>}
          {pedido.trocoPara ? <span>Troco p/ {brl(pedido.trocoPara)}</span> : null}
        </div>
        {pedido.status === "cancelado" && pedido.motivoCancelamento && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-2.5 text-xs">
            <p className="font-medium text-destructive">
              Motivo do cancelamento: {pedido.motivoCancelamento}
            </p>
            {pedido.obsCancelamento && (
              <p className="mt-0.5 text-muted-foreground">{pedido.obsCancelamento}</p>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <span className="text-lg font-semibold tabular-nums">{brl(pedido.total)}</span>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <a
                href={reciboWhatsApp(pedido)}
                target="_blank"
                rel="noreferrer"
                className="text-success"
              >
                <MessageCircle className="size-4" />
                Recibo
              </a>
            </Button>
            {fiadoEmAberto(pedido) && (
                <Button size="sm" variant="outline" className="text-success" onClick={(evento) => onAcao(pedido, "baixa", evento.currentTarget)}>
                  <BadgeDollarSign className="size-4" />
                  Dar Baixa / Pago
                </Button>
            )}
            {pedido.status !== "concluido" && pedido.status !== "cancelado" && (
                <Button size="sm" variant="outline" onClick={(evento) => onAcao(pedido, "editar", evento.currentTarget)}>
                  <Pencil className="size-4" />
                  Editar
                </Button>
            )}
            {avancar && (
              <Button
                size="sm"
                onClick={() => {
                  onAvancar(pedido, avancar);
                }}
              >
                {avancar === "em-rota" ? (
                  <Truck className="size-4" />
                ) : (
                  <CheckCircle2 className="size-4" />
                )}
                {acaoStatusLabel(pedido.status)}
              </Button>
            )}
            {pedido.status !== "cancelado" && (
                <Button size="sm" variant="ghost" onClick={(evento) => onAcao(pedido, "cancelar", evento.currentTarget)}>
                  <XCircle className="size-4" />
                  Cancelar
                </Button>
            )}
              <Button size="sm" variant="ghost" className="text-destructive" aria-label={`Excluir venda #${pedido.numero}`} onClick={(evento) => onAcao(pedido, "excluir", evento.currentTarget)}>
                <Trash2 className="size-4" /> Excluir
              </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
});

function PedidosPage() {
  const { pedidos, alterarStatus } = usePedidos();
  const { produtos } = useEstoque();
  const { clientes } = useClientes();
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [filtroForma, setFiltroForma] = useState<FiltroForma>("especie");
  const [busca, setBusca] = useState("");
  const buscaAdiada = useDeferredValue(busca);
  const [acaoAberta, setAcaoAberta] = useState<{ pedidoId: string; acao: AcaoPedido } | null>(null);
  const origemAcao = useRef<HTMLElement | null>(null);
  const abrirAcao = useCallback((pedido: Pedido, acao: AcaoPedido, origem: HTMLElement) => {
    origemAcao.current = origem;
    setAcaoAberta({ pedidoId: pedido.id, acao });
  }, []);
  const fecharAcao = useCallback((aberto: boolean) => {
    if (aberto) return;
    setAcaoAberta(null);
    requestAnimationFrame(() => {
      if (origemAcao.current?.isConnected) origemAcao.current.focus();
    });
  }, []);
  const avancarPedido = useCallback((pedido: Pedido, status: StatusPedido) => {
    alterarStatus(pedido.id, status);
    toast.success(`Pedido #${pedido.numero}: ${STATUS_PEDIDO_LABEL[status]}`);
  }, [alterarStatus]);
  const [limiteVisivel, setLimiteVisivel] = useState(50);
  const periodo = usePeriodo("hoje");

  const doPeriodo = useMemo(
    () => pedidos.filter((p) => dentroFaixa(p.criadoEm, periodo.faixa)),
    [pedidos, periodo.faixa],
  );

  const codigoPorCliente = useMemo(
    () => new Map(clientes.map((c) => [c.id, String(c.codigo ?? "")])),
    [clientes],
  );
  const indiceBusca = useMemo(
    () => indexarBuscaVendas(doPeriodo, codigoPorCliente),
    [doPeriodo, codigoPorCliente],
  );

  const pesquisados = useMemo(
    () => pesquisarVendas(doPeriodo, indiceBusca, buscaAdiada),
    [buscaAdiada, doPeriodo, indiceBusca],
  );
  const grupos = useMemo(() => agruparVendas(pesquisados), [pesquisados]);
  const porForma = (forma: FiltroForma) => grupos.formas[forma];

  const lista = useMemo(() => {
    if (filtro === "todos") return pesquisados;
    if (filtro === "por-forma") return grupos.formas[filtroForma];
    return grupos.status[filtro];
  }, [filtro, filtroForma, pesquisados, grupos]);

  useEffect(
    () => setLimiteVisivel(50),
    [buscaAdiada, filtro, filtroForma, periodo.faixa.inicio, periodo.faixa.fim],
  );

  const listaVisivel = useMemo(() => lista.slice(0, limiteVisivel), [lista, limiteVisivel]);

  const contar = (s: Filtro) => {
    if (s === "todos") return pesquisados.length;
    if (s === "por-forma") return porForma(filtroForma).length;
    return grupos.status[s].length;
  };

  const faturamento = useMemo(() => doPeriodo
    .filter((p) => p.status !== "cancelado")
    .reduce((s, p) => s + p.total, 0), [doPeriodo]);

  const pedidoAcao = acaoAberta ? pedidos.find((pedido) => pedido.id === acaoAberta.pedidoId) : undefined;

  const tabs: { valor: Filtro; label: string }[] = [
    { valor: "todos", label: "Todos" },
    { valor: "pendente", label: "Pendentes" },
    { valor: "em-rota", label: "Em rota" },
    { valor: "concluido", label: "Concluídos" },
    { valor: "cancelado", label: "Cancelados" },
    { valor: "por-forma", label: "Pedidos por forma" },
  ];

  const subFormas: { valor: FiltroForma; label: string }[] = [
    { valor: "especie", label: "Espécie" },
    { valor: "pix", label: "PIX" },
    { valor: "cartao", label: "Cartão" },
    { valor: "fiado", label: "Fiado" },
  ];

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Vendas</h1>
          <p className="text-sm text-muted-foreground">
            {doPeriodo.length} pedido(s) no período · {brl(faturamento)} em vendas
          </p>
        </div>
        <div className="grid w-full gap-2 sm:w-auto sm:grid-cols-[auto_minmax(20rem,26rem)] sm:items-end">
          <FiltroPeriodo estado={periodo} />
          <div className="grid gap-2">
            <PdvDrawer>
              <Button size="lg" className="w-full">
                <Plus className="size-4" />
                Nova venda
              </Button>
            </PdvDrawer>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                value={busca}
                onChange={(evento) => setBusca(evento.target.value)}
                placeholder="Buscar por nº do pedido, código do cliente, nome ou endereço..."
                aria-label="Buscar vendas por número do pedido, cliente, entregador ou endereço"
                className="pl-9"
              />
            </div>
          </div>
        </div>
      </header>

      <Tabs value={filtro} onValueChange={(v) => setFiltro(v as Filtro)}>
        <TabsList className="flex-wrap">
          {tabs.map((t) => (
            <TabsTrigger key={t.valor} value={t.valor}>
              {t.label} ({contar(t.valor)})
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {filtro === "por-forma" && (
        <div className="flex flex-wrap gap-2">
          {subFormas.map((s) => (
            <Button
              key={s.valor}
              size="sm"
              variant={filtroForma === s.valor ? "default" : "outline"}
              onClick={() => setFiltroForma(s.valor)}
            >
              {s.label} ({porForma(s.valor).length})
            </Button>
          ))}
        </div>
      )}

      {lista.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <Truck className="size-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              {busca
                ? "Nenhum pedido encontrado para esta busca."
                : "Nenhum pedido neste filtro. Registre uma venda no PDV Express."}
            </p>
            <PdvDrawer>
              <Button variant="outline">
                <Plus className="size-4" />
                Nova venda
              </Button>
            </PdvDrawer>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {listaVisivel.map((p) => (
            <PedidoCard key={p.id} pedido={p} produtos={produtos} onAcao={abrirAcao} onAvancar={avancarPedido} />
          ))}
          {listaVisivel.length < lista.length && (
            <div className="flex justify-center xl:col-span-2">
              <Button variant="outline" onClick={() => setLimiteVisivel((v) => v + 50)}>
                Carregar mais vendas
              </Button>
            </div>
          )}
        </div>
      )}
      {pedidoAcao && acaoAberta ? (
        <div key={`${pedidoAcao.id}-${acaoAberta.acao}`}>
          {acaoAberta.acao === "detalhes" && <DetalhesPedidoDialog pedido={pedidoAcao} open onOpenChange={fecharAcao} />}
          {acaoAberta.acao === "editar" && <EditarPedidoDialog pedido={pedidoAcao} open onOpenChange={fecharAcao} />}
          {acaoAberta.acao === "cancelar" && <CancelarPedidoDialog pedido={pedidoAcao} open onOpenChange={fecharAcao} />}
          {acaoAberta.acao === "excluir" && <ExcluirPedidoDialog pedido={pedidoAcao} open onOpenChange={fecharAcao} />}
          {acaoAberta.acao === "baixa" && <BaixaFiadoDialog pedido={pedidoAcao} open onOpenChange={fecharAcao} />}
        </div>
      ) : null}
    </div>
  );
}
