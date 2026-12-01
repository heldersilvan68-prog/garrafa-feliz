import { brl } from "@/lib/erp";
import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Download,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmarExclusao } from "@/components/confirmar-exclusao";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ClienteDetalhes } from "@/components/cliente-detalhes";
import { ClienteDialog } from "@/components/cliente-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ImportarClientesCsv } from "@/components/clientes/importar-clientes-csv";
import { useClientes } from "@/context/clientes";
import {
  classificarClientes,
  COLUNAS_CLIENTES_CSV,
  linhasClientesCsv,
  type SituacaoCliente,
} from "@/lib/clientes-exportacao";
import { baixarCSV } from "@/lib/relatorios";
import { usePedidos } from "@/context/pedidos";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import {
  diasRestantes,
  filtrarClientes,
  formatarData,
  hojeISO,
  ordenarPorCodigo,
  linkWhatsApp,
  proximaCompra,
  rotuloCliente,
  STATUS_LABEL,
  statusRecompra,
  type Cliente,
  type StatusRecompra,
} from "@/lib/clientes";

export const Route = createFileRoute("/_authenticated/clientes")({
  head: () => ({
    meta: [
      { title: "Clientes e Próxima Compra — AquaERP" },
      {
        name: "description",
        content:
          "Cadastro de clientes com consumo médio, previsão da próxima compra e lembretes de recompra por WhatsApp.",
      },
      { property: "og:title", content: "Clientes e Próxima Compra — AquaERP" },
      {
        property: "og:description",
        content: "Previsão de recompra e lembretes automáticos por WhatsApp.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ClientesPage,
});

const TABS: { id: "todos" | "lembrar" | "atrasado" | "ok"; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "lembrar", label: "Lembrar hoje" },
  { id: "atrasado", label: "Atrasados" },
  { id: "ok", label: "Em dia" },
];

const badgeVariant = (s: StatusRecompra) =>
  s === "atrasado" ? "destructive" : s === "ok" ? "outline" : "secondary";

function StatusBadge({ status }: { status: StatusRecompra }) {
  return (
    <Badge
      variant={badgeVariant(status)}
      className={
        status === "hoje"
          ? "bg-warning/25 text-warning-foreground"
          : status === "amanha"
            ? "bg-primary/10 text-primary"
          : status === "em-breve"
            ? "bg-primary/10 text-primary"
            : undefined
      }
    >
      {STATUS_LABEL[status]}
    </Badge>
  );
}

function WhatsAppButton({ cliente }: { cliente: Cliente }) {
  return (
    <Button
      asChild
      size="icon"
      className="shrink-0 bg-success text-success-foreground hover:bg-success/90"
      aria-label={`Lembrar ${cliente.nome} pelo WhatsApp`}
    >
      <a href={linkWhatsApp(cliente)} target="_blank" rel="noreferrer">
        <MessageCircle className="size-4" />
      </a>
    </Button>
  );
}

function ClientesPage() {
  const { clientes, carregando, remover, registrarCompra } = useClientes();
  const { pedidos } = usePedidos();
  const [busca, setBusca] = useState("");
  const [aba, setAba] = useState<(typeof TABS)[number]["id"]>("todos");
  const [detalhe, setDetalhe] = useState<string | null>(null);
  const [expandido, setExpandido] = useState(false);
  const [modalAtivos, setModalAtivos] = useState(false);
  const [modalInativos, setModalInativos] = useState(false);
  const [limiteVisivel, setLimiteVisivel] = useState(50);

  // Ativos = pelo menos 1 pedido válido nos últimos 30 dias corridos.
  const base = useMemo(() => {
    const { ativos, inativos } = classificarClientes(clientes, pedidos);
    const total = clientes.length;
    const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
    return { total, ativos, inativos, pct };
  }, [clientes, pedidos]);

  const situacaoDe = useMemo(() => {
    const ativos = new Set(base.ativos.map((c) => c.id));
    return (c: Cliente): SituacaoCliente => (ativos.has(c.id) ? "ativo" : "inativo");
  }, [base.ativos]);

  const exportar = (filtro: "todos" | "ativos" | "inativos") => {
    const lista = filtro === "todos" ? clientes : filtro === "ativos" ? base.ativos : base.inativos;
    baixarCSV(`clientes-${filtro}`, COLUNAS_CLIENTES_CSV, linhasClientesCsv(lista, situacaoDe));
  };

  const dadosPizza = useMemo(
    () => [
      { nome: "Ativos", valor: base.ativos.length, cor: "var(--color-success)" },
      { nome: "Inativos", valor: base.inativos.length, cor: "var(--color-destructive)" },
    ],
    [base.ativos.length, base.inativos.length],
  );

  const lista = useMemo(() => {
    return ordenarPorCodigo(filtrarClientes(clientes, busca))
      .filter((c) => {
        const s = statusRecompra(c);
        if (aba === "todos") return true;
        if (aba === "lembrar") return s === "hoje";
        if (aba === "atrasado") return s === "atrasado";
        return s === "ok" || s === "amanha" || s === "em-breve";
      });
  }, [clientes, busca, aba]);
  useEffect(() => setLimiteVisivel(50), [busca, aba]);
  const listaVisivel = useMemo(() => lista.slice(0, limiteVisivel), [lista, limiteVisivel]);

  // Estritamente: previsão igual à data de hoje (fuso America/Bahia).
  const lembrarHoje = useMemo(
    () => clientes.filter((c) => proximaCompra(c) === hojeISO()),
    [clientes],
  );

  const selecionado = clientes.find((c) => c.id === detalhe) ?? null;


  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <header className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight sm:text-3xl">Clientes</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Consumo médio, previsão da próxima compra e lembretes de recompra.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ImportarClientesCsv />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" disabled={carregando || clientes.length === 0}>
                <Download /> Exportar clientes
                <ChevronDown className="size-4 opacity-70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
              <DropdownMenuLabel>Planilha CSV</DropdownMenuLabel>
              <DropdownMenuItem onClick={() => exportar("todos")}>
                Todos ({base.total})
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportar("ativos")}>
                Somente ativos ({base.ativos.length})
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportar("inativos")}>
                Somente inativos ({base.inativos.length})
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <ClienteDialog>
            <Button className="shadow-[var(--shadow-card)]">
              <Plus /> Novo cliente
            </Button>
          </ClienteDialog>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="shadow-[var(--shadow-card)]">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Total de clientes</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{base.total}</p>
              <p className="mt-1 text-xs text-muted-foreground">Cadastros na base</p>
            </CardContent>
          </Card>
          <Card
            className="cursor-pointer border-success/40 bg-success/5 shadow-[var(--shadow-card)] transition-colors hover:bg-success/10"
            onClick={() => setModalAtivos(true)}
          >
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Clientes ativos</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-success">{base.ativos.length}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {base.pct(base.ativos.length)}% · pedido nos últimos 30 dias
              </p>
            </CardContent>
          </Card>
          <Card
            className="cursor-pointer border-destructive/40 bg-destructive/5 shadow-[var(--shadow-card)] transition-colors hover:bg-destructive/10"
            onClick={() => setModalInativos(true)}
          >
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Clientes inativos</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-destructive">
                {base.inativos.length}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {base.pct(base.inativos.length)}% · sem compras há mais de 30 dias
              </p>
            </CardContent>
          </Card>
        </div>

        <Card className="shadow-[var(--shadow-card)]">
          <CardHeader className="pb-0">
            <CardTitle className="text-base">Composição da base</CardTitle>
          </CardHeader>
          <CardContent className="h-[180px] p-2">
            {base.total === 0 ? (
              <p className="grid h-full place-items-center text-sm text-muted-foreground">
                Nenhum cliente cadastrado.
              </p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Tooltip
                    formatter={(v: number, n: string) => [`${v} (${base.pct(v)}%)`, n]}
                    contentStyle={{
                      background: "var(--color-card)",
                      border: "1px solid var(--color-border)",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Pie
                    data={dadosPizza}
                    dataKey="valor"
                    nameKey="nome"
                    innerRadius={45}
                    outerRadius={70}
                    paddingAngle={2}
                  >
                    {dadosPizza.map((d) => (
                      <Cell key={d.nome} fill={d.cor} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>



      <Card className="border-warning/40 bg-warning/10 shadow-[var(--shadow-card)]">
        <CardHeader className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 space-y-0">
          <CardTitle className="flex min-w-0 items-center gap-2 text-base">
            <CalendarClock className="size-4" /> Clientes para lembrar hoje
          </CardTitle>
          <Badge variant="secondary" className="shrink-0">
            {lembrarHoje.length}
          </Badge>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {lembrarHoje.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhum cliente previsto para recompra hoje.
            </p>
          )}
          {(expandido ? lembrarHoje : lembrarHoje.slice(0, 3)).map((c) => (
            <div
              key={c.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-border bg-card p-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{rotuloCliente(c)}</p>
                <p className="text-xs text-muted-foreground">
                  Previsto para {formatarData(proximaCompra(c))} · hoje
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setDetalhe(c.id)}>
                  <Users /> Perfil
                </Button>
                <WhatsAppButton cliente={c} />
              </div>
            </div>
          ))}
          {lembrarHoje.length > 3 && (
            <Button
              variant="ghost"
              size="sm"
              className="self-start"
              onClick={() => setExpandido((v) => !v)}
            >
              {expandido ? (
                <>
                  <ChevronUp className="size-4" /> Ver menos
                </>
              ) : (
                <>
                  <ChevronDown className="size-4" /> Ver todos ({lembrarHoje.length})
                </>
              )}
            </Button>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={aba} onValueChange={(v) => setAba(v as typeof aba)}>
          <TabsList>
            {TABS.map((t) => (
              <TabsTrigger key={t.id} value={t.id}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por código, nome ou telefone..."
            className="pl-9"
          />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {listaVisivel.map((c) => {
          const status = statusRecompra(c);
          const dias = diasRestantes(c);
          return (
            <Card key={c.id} className="shadow-[var(--shadow-card)]">
              <CardHeader className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 space-y-0">
                <div className="min-w-0">
                  <CardTitle className="truncate text-base">{rotuloCliente(c)}</CardTitle>
                  <p className="truncate text-xs text-muted-foreground">{c.endereco}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <StatusBadge status={status} />
                  {(c.divida ?? 0) > 0 && (
                    <Badge variant="destructive" className="font-semibold tracking-wide">
                      PENDENTE
                    </Badge>
                  )}
                  {(c.saldoCredito ?? 0) > 0 && (
                    <Badge variant="outline" className="border-success text-success">
                      Crédito: {brl(c.saldoCredito ?? 0)}
                    </Badge>
                  )}
                  <Badge variant={(c.valesSaldo ?? 0) > 0 ? "default" : "secondary"}>
                    Saldo: {c.valesSaldo ?? 0} vales
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-xs text-muted-foreground">Consumo médio</p>
                    <p className="font-medium tabular-nums">{c.consumoMedioDias} dias</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Última compra</p>
                    <p className="font-medium tabular-nums">{formatarData(c.ultimaCompra)}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-xs text-muted-foreground">Próxima compra prevista</p>
                    <p className="font-semibold tabular-nums">
                      {formatarData(proximaCompra(c))}{" "}
                      <span className="text-xs font-normal text-muted-foreground">
                        (
                        {dias < 0
                          ? `${Math.abs(dias)} dia(s) atrasado`
                          : dias === 0
                            ? "hoje"
                            : `em ${dias} dia(s)`}
                        )
                      </span>
                    </p>
                  </div>
                </div>

                <Separator />

                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => setDetalhe(c.id)}>
                    <Users /> Perfil
                  </Button>
                  <ClienteDialog cliente={c}>
                    <Button variant="outline" size="sm">
                      <Pencil /> Editar
                    </Button>
                  </ClienteDialog>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      registrarCompra(c.id, "Compra registrada", 0, hojeISO());
                      toast.success("Compra registrada. Previsão atualizada.");
                    }}
                  >
                    <ShoppingBag /> Comprou hoje
                  </Button>
                  <div className="ml-auto flex items-center gap-2">
                    <ConfirmarExclusao
                      titulo={`Excluir ${c.nome}?`}
                      descricao="O cliente e o histórico de compras serão removidos. Esta ação não pode ser desfeita."
                      sucesso="Cliente removido."
                      onConfirmar={() => remover(c.id)}
                    >
                      <Button variant="ghost" size="icon" aria-label={`Excluir ${c.nome}`}>
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    </ConfirmarExclusao>
                    <WhatsAppButton cliente={c} />
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
        {lista.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhum cliente encontrado.</p>
        )}
        {listaVisivel.length < lista.length && (
          <div className="flex justify-center md:col-span-2 xl:col-span-3">
            <Button variant="outline" onClick={() => setLimiteVisivel((v) => v + 50)}>
              Carregar mais clientes
            </Button>
          </div>
        )}
      </div>

      <Dialog open={modalAtivos} onOpenChange={setModalAtivos}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Clientes ativos</DialogTitle>
            <DialogDescription>
              {base.ativos.length} cliente(s) com pedido nos últimos 30 dias.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto">
            {base.ativos.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Nenhum cliente ativo no período.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {ordenarPorCodigo(base.ativos).map((c) => (
                  <li
                    key={c.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-border bg-card p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{rotuloCliente(c)}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {c.telefone} · última compra {formatarData(c.ultimaCompra)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => {
                        setModalAtivos(false);
                        setDetalhe(c.id);
                      }}>
                        <Users /> Perfil
                      </Button>
                      <WhatsAppButton cliente={c} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={modalInativos} onOpenChange={setModalInativos}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Clientes inativos</DialogTitle>
            <DialogDescription>
              {base.inativos.length} cliente(s) sem compras há mais de 30 dias.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto">
            {base.inativos.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Nenhum cliente inativo. Todos compraram recentemente.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {ordenarPorCodigo(base.inativos).map((c) => {
                  const dias = Math.round(
                    (new Date(hojeISO()).getTime() - new Date(`${c.ultimaCompra}T00:00:00`).getTime()) /
                      86_400_000,
                  );
                  return (
                    <li
                      key={c.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-border bg-card p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{rotuloCliente(c)}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {c.telefone} · {dias} dia(s) sem comprar
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => {
                          setModalInativos(false);
                          setDetalhe(c.id);
                        }}>
                          <Users /> Perfil
                        </Button>
                        <WhatsAppButton cliente={c} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ClienteDetalhes
        cliente={selecionado}
        aberto={!!selecionado}
        onOpenChange={(o) => !o && setDetalhe(null)}
      />
    </div>
  );
}
