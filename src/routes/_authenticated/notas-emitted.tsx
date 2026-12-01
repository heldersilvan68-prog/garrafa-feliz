import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Download, FilePlus2, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfirmarExclusao } from "@/components/confirmar-exclusao";
import { useAuth } from "@/hooks/use-auth";
import { formatarDataHora } from "@/lib/cliente-insights";
import { brl } from "@/lib/erp";
import {
  baixarXmlNota,
  mapearNotaEmitida,
  MODELO_LABEL,
  STATUS_NOTA_LABEL,
  STATUS_NOTA_OPCOES,
  textoDeBuscaNota,
  type NotaEmitida,
  type StatusNota,
} from "@/lib/notas-emitted";
import { supabase } from "@/integrations/supabase/client";

type FiltroStatus = "todos" | StatusNota;

const COR_STATUS: Record<StatusNota, string> = {
  teste: "text-muted-foreground",
  emitida: "text-success",
  cancelada: "text-destructive",
};

export const Route = createFileRoute("/_authenticated/notas-emitted")({
  head: () => ({
    meta: [
      { title: "Notas Emitidas — AquaERP" },
      {
        name: "description",
        content:
          "Histórico de notas fiscais geradas no sistema com situação, valor e download do arquivo XML.",
      },
      { property: "og:title", content: "Notas Emitidas — AquaERP" },
      {
        property: "og:description",
        content: "Todas as notas NFC-e e NF-e geradas, com situação e arquivo para download.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TelaNotasEmitidas,
});

function TelaNotasEmitidas() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<FiltroStatus>("todos");

  const notasQ = useQuery({
    queryKey: ["fiscal_notas", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_notas")
        .select("*")
        .order("criado_em", { ascending: false });
      if (error) throw error;
      return (data ?? []).map(mapearNotaEmitida);
    },
  });
  const notas = notasQ.data ?? [];

  const contagem = useMemo(() => {
    const c: Record<FiltroStatus, number> = { todos: notas.length, teste: 0, emitida: 0, cancelada: 0 };
    for (const n of notas) c[n.status] += 1;
    return c;
  }, [notas]);

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return notas.filter((n) => {
      if (filtro !== "todos" && n.status !== filtro) return false;
      return !termo || textoDeBuscaNota(n).includes(termo);
    });
  }, [notas, busca, filtro]);

  const mudarStatus = async (nota: NotaEmitida, status: StatusNota) => {
    if (status === nota.status) return;
    const { error } = await supabase.from("fiscal_notas").update({ status }).eq("id", nota.id);
    if (error) {
      toast.error("Não foi possível alterar a situação da nota.");
      return;
    }
    await qc.invalidateQueries({ queryKey: ["fiscal_notas", user?.id] });
    toast.success(`${MODELO_LABEL[nota.modelo]} nº ${nota.numero}: ${STATUS_NOTA_LABEL[status]}.`);
  };

  const excluir = async (nota: NotaEmitida) => {
    const { error } = await supabase.from("fiscal_notas").delete().eq("id", nota.id);
    if (error) {
      toast.error("Não foi possível remover a nota.");
      return;
    }
    await qc.invalidateQueries({ queryKey: ["fiscal_notas", user?.id] });
    toast.success("Nota removida da lista.");
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Notas Emitidas</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Todas as notas geradas no sistema, com situação e arquivo XML para baixar.
          </p>
        </div>
        <Link to="/nota-fiscal">
          <Button variant="outline">
            <FilePlus2 /> Nova nota
          </Button>
        </Link>
      </header>

      <Card className="shadow-[var(--shadow-card)]">
        <CardContent className="flex flex-col gap-3 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar por número, cliente ou CPF/CNPJ"
                className="pl-9"
                aria-label="Buscar notas"
              />
            </div>
            <Tabs
              value={filtro}
              onValueChange={(v) => setFiltro(v as FiltroStatus)}
              className="w-full sm:w-auto"
            >
              <TabsList className="w-full justify-start sm:w-auto">
                <TabsTrigger value="todos">Todos ({contagem.todos})</TabsTrigger>
                <TabsTrigger value="teste">Em teste ({contagem.teste})</TabsTrigger>
                <TabsTrigger value="emitida">Emitidas ({contagem.emitida})</TabsTrigger>
                <TabsTrigger value="cancelada">Canceladas ({contagem.cancelada})</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Número</TableHead>
                <TableHead>Destinatário</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead className="text-right">Arquivo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {notasQ.isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                    Carregando notas...
                  </TableCell>
                </TableRow>
              ) : lista.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                    {notas.length === 0
                      ? "Nenhuma nota gerada ainda. Use a aba Nota fiscal para emitir a primeira."
                      : "Nenhuma nota com esse filtro."}
                  </TableCell>
                </TableRow>
              ) : (
                lista.map((nota) => (
                  <TableRow key={nota.id}>
                    <TableCell className="whitespace-nowrap">
                      {formatarDataHora(nota.criadoEm)}
                    </TableCell>
                    <TableCell>{MODELO_LABEL[nota.modelo]}</TableCell>
                    <TableCell className="font-medium tabular-nums">
                      {nota.numero}
                      <span className="text-xs text-muted-foreground"> · sér. {nota.serie}</span>
                    </TableCell>
                    <TableCell className="max-w-[280px]">
                      <div className="truncate">{nota.destinatarioNome || "Consumidor final"}</div>
                      {nota.destinatarioDocumento ? (
                        <div className="truncate text-xs text-muted-foreground tabular-nums">
                          {nota.destinatarioDocumento}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {brl(nota.total)}
                    </TableCell>
                    <TableCell>
                      <Select
                        value={nota.status}
                        onValueChange={(v) => mudarStatus(nota, v as StatusNota)}
                      >
                        <SelectTrigger
                          aria-label={`Situação da nota ${nota.numero}`}
                          className={`h-8 w-[150px] border-0 bg-transparent px-2 font-medium ${COR_STATUS[nota.status]}`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STATUS_NOTA_OPCOES.map((s) => (
                            <SelectItem key={s} value={s}>
                              {STATUS_NOTA_LABEL[s]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => baixarXmlNota(nota)}
                          disabled={!nota.xml}
                        >
                          <Download /> XML
                        </Button>
                        <ConfirmarExclusao
                          titulo="Remover esta nota?"
                          descricao="A nota sai da lista e o arquivo XML guardado é apagado. A numeração já emitida não é reaproveitada."
                          sucesso="Nota removida."
                          onConfirmar={() => excluir(nota)}
                        >
                          <Button size="icon" variant="ghost" aria-label={`Remover nota ${nota.numero}`}>
                            <Trash2 className="size-4" />
                          </Button>
                        </ConfirmarExclusao>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
