import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FiltroPeriodo } from "@/components/filtro-periodo";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { usePeriodo } from "@/hooks/use-periodo";
import { useEstoque } from "@/context/estoque";
import { brl } from "@/lib/erp";
import { paraMovimentoVasilhame, type VasilhameRow } from "@/lib/mapeadores";
import { FIM_TUDO, INICIO_TUDO } from "@/lib/periodo";
import { resumoQuebras } from "@/lib/quebras";
import type { MovimentoVasilhame } from "@/lib/vasilhames";

const TIPOS = ["avaria_cheio", "avaria_vazio", "entrada", "envasado", "retorno_sem_envase", "compra"] as const;
const LIMITE_INICIAL = 20;

function Indicador({ titulo, valor, nota, destaque }: { titulo: string; valor: string; nota?: string; destaque?: boolean }) {
  return (
    <div className={`min-w-0 rounded-lg border p-3 ${destaque ? "border-destructive/30 bg-destructive/5" : "border-border bg-muted/30"}`}>
      <p className="text-xs text-muted-foreground">{titulo}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{valor}</p>
      {nota ? <p className="mt-0.5 text-xs text-muted-foreground">{nota}</p> : null}
    </div>
  );
}

/** Quebras e movimentação das cargas no período, lidas do histórico de vasilhames. */
export function ControleQuebras() {
  const { userId } = useAuth();
  const { produtos, faltantesPagosPorProduto } = useEstoque();
  const pendentesFrete = Object.values(faltantesPagosPorProduto).reduce((t, n) => t + n, 0);
  const periodo = usePeriodo("mes");
  const { inicio, fim } = periodo.faixa;
  const [todas, setTodas] = useState(false);

  const consulta = useQuery({
    queryKey: ["movimentos-vasilhames", "controle-quebras", inicio, fim, userId],
    enabled: !!userId,
    queryFn: async () => {
      const linhas: MovimentoVasilhame[] = [];
      for (let de = 0; ; de += 1000) {
        let q = supabase.from("returnable_movements").select("*").in("tipo", [...TIPOS]);
        if (inicio && inicio !== INICIO_TUDO) q = q.gte("created_at", `${inicio}T00:00:00-03:00`);
        if (fim && fim !== FIM_TUDO) q = q.lte("created_at", `${fim}T23:59:59.999-03:00`);
        const { data, error } = await q
          .order("created_at", { ascending: false })
          .order("id", { ascending: true })
          .range(de, de + 999);
        if (error) throw error;
        linhas.push(...(data as VasilhameRow[]).map(paraMovimentoVasilhame));
        if ((data?.length ?? 0) < 1000) break;
      }
      return linhas;
    },
    staleTime: 30_000,
  });

  const r = useMemo(() => resumoQuebras(consulta.data ?? []), [consulta.data]);
  const nomes = useMemo(() => new Map(produtos.map((p) => [p.id, p.nome])), [produtos]);
  const visiveis = todas ? r.quebras : r.quebras.slice(0, LIMITE_INICIAL);

  return (
    <Card className="shadow-[var(--shadow-card)]" data-testid="controle-quebras">
      <CardHeader>
        <CardTitle className="text-base">Controle de quebras e cargas</CardTitle>
        <p className="text-sm text-muted-foreground">
          Garrafões quebrados por motivo, prejuízo, bonificação da fonte e movimentação das cargas no período.
        </p>
        <FiltroPeriodo estado={periodo} className="pt-2" />
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {consulta.isError ? (
          <p className="text-sm text-destructive">Não foi possível carregar as quebras do período.</p>
        ) : consulta.isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando...</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Indicador destaque titulo="Garrafões quebrados" valor={String(r.quebrados)} nota={`${r.quebradosNaCarga} na carga · ${r.quebrados - r.quebradosNaCarga} no depósito`} />
              <Indicador destaque titulo="Prejuízo com quebras" valor={brl(r.prejuizo)} nota={r.aguaPagaBoia > 0 ? `Inclui ${brl(r.aguaPagaBoia)} de água paga em boias` : "Garrafões e água perdida"} />
              <Indicador titulo="Quebra sobre a carga" valor={`${r.percentualQuebraCarga.toLocaleString("pt-BR")}%`} nota={`${r.quebradosNaCarga} de ${r.cargaEnviada} garrafões das cargas`} />
              <Indicador titulo="Bonificação da fonte" valor={`${r.bonificacao} água(s)`} nota={`${brl(r.descontoBonificacao)} descontados das cargas`} />
              <Indicador titulo="Cargas recebidas" valor={String(r.cargas)} nota={`${r.cheiosRecebidos} cheios entraram no depósito`} />
              <Indicador titulo="Pago à fonte (envase)" valor={brl(r.pagoFonte)} nota={r.cheiosRecebidos > 0 ? `${brl(r.pagoFonte / r.cheiosRecebidos)} por cheio recebido` : "Sem cargas no período"} />
              <Indicador titulo="Vazios enviados à fonte" valor={String(r.enviadosFonte)} nota={`${r.retornadosSemEnvase} voltaram sem envasar`} />
              <Indicador destaque={pendentesFrete > 0} titulo="Águas pendentes com o frete" valor={String(pendentesFrete)} nota={pendentesFrete > 0 ? "Já pagas · aguardando o retorno do frete" : "Tudo recebido · nenhuma água pendente"} />
              <Indicador titulo="Vasilhames novos comprados" valor={String(r.novos)} nota={brl(r.valorNovos)} />
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="min-w-0">
                <p className="mb-2 text-sm font-semibold">Quebras por motivo</p>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Motivo</TableHead>
                      <TableHead className="text-right">Lançamentos</TableHead>
                      <TableHead className="text-right">Quantidade</TableHead>
                      <TableHead className="text-right">Prejuízo</TableHead>
                      <TableHead className="text-right">% das quebras</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {r.porMotivo.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className="text-sm text-muted-foreground">Nenhuma quebra registrada no período.</TableCell>
                      </TableRow>
                    )}
                    {r.porMotivo.map((m) => (
                      <TableRow key={m.motivo} data-testid="quebra-motivo">
                        <TableCell className="font-medium">{m.motivo}</TableCell>
                        <TableCell className="text-right tabular-nums">{m.ocorrencias}</TableCell>
                        <TableCell className="text-right tabular-nums">{m.qtd}</TableCell>
                        <TableCell className="text-right tabular-nums">{brl(m.prejuizo)}</TableCell>
                        <TableCell className="text-right tabular-nums">{r.quebrados > 0 ? Math.round((m.qtd / r.quebrados) * 100) : 0}%</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="min-w-0">
                <p className="mb-2 text-sm font-semibold">Quebras por funcionário</p>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Funcionário</TableHead>
                      <TableHead className="text-right">Quantidade</TableHead>
                      <TableHead className="text-right">Prejuízo</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {r.porResponsavel.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={3} className="text-sm text-muted-foreground">Nenhuma quebra com funcionário informado.</TableCell>
                      </TableRow>
                    )}
                    {r.porResponsavel.map((f) => (
                      <TableRow key={f.nome}>
                        <TableCell className="font-medium">{f.nome}</TableCell>
                        <TableCell className="text-right tabular-nums">{f.qtd}</TableCell>
                        <TableCell className="text-right tabular-nums">{brl(f.prejuizo)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>

            <div className="min-w-0">
              <p className="mb-2 text-sm font-semibold">Lançamentos de quebra</p>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data/Hora</TableHead>
                    <TableHead>Produto</TableHead>
                    <TableHead>Motivo</TableHead>
                    <TableHead>Onde</TableHead>
                    <TableHead>Funcionário</TableHead>
                    <TableHead className="text-right">Quantidade</TableHead>
                    <TableHead className="text-right">Prejuízo</TableHead>
                    <TableHead className="text-right">Bonificação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visiveis.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} className="text-sm text-muted-foreground">Nenhuma quebra registrada no período.</TableCell>
                    </TableRow>
                  )}
                  {visiveis.map((q) => (
                    <TableRow key={q.id}>
                      <TableCell className="whitespace-nowrap">{new Date(q.em).toLocaleString("pt-BR")}</TableCell>
                      <TableCell>{(q.produtoId && nomes.get(q.produtoId)) || "—"}</TableCell>
                      <TableCell className="font-medium">{q.motivo}</TableCell>
                      <TableCell>{q.naCarga ? "Carga" : "Depósito"}</TableCell>
                      <TableCell>{q.responsavel || "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">{q.qtd}</TableCell>
                      <TableCell className="text-right tabular-nums">{brl(q.prejuizo)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {q.bonificacao > 0 ? `${q.bonificacao} água(s)${q.descontoBonificacao > 0 ? ` · ${brl(q.descontoBonificacao)}` : ""}` : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {r.quebras.length > LIMITE_INICIAL && (
                <div className="flex justify-center border-t border-border pt-4">
                  <Button variant="outline" onClick={() => setTodas((v) => !v)}>
                    {todas ? "Mostrar menos" : `Mostrar todos os ${r.quebras.length} lançamentos`}
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
