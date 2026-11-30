import { useMemo } from "react";
import { FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useEstoque } from "@/context/estoque";
import { usePedidos } from "@/context/pedidos";
import { brl, custoUnidades, expandirComposicao, rotuloEstoque, unidPorFardo } from "@/lib/erp";
import { totalItemPedido } from "@/lib/pedidos";
import { dentroFaixa, rotuloFaixa, type Faixa } from "@/lib/periodo";
import { baixarCSV } from "@/lib/relatorios";

/** Relatório operacional: giro por produto, lucro bruto e necessidade de reposição. */
export function AnaliseProdutos({ faixa }: { faixa: Faixa }) {
  const { produtos } = useEstoque();
  const { pedidosLoja: pedidos } = usePedidos();

  const linhas = useMemo(() => {
    const validos = pedidos.filter((p) => p.status !== "cancelado" && dentroFaixa(p.criadoEm, faixa));
    const porId = new Map(produtos.map((p) => [p.id, p]));
    // Modalidades: giro, CMV e faturamento rateados por produto consumido
    // (a composição inclui implicitamente 1 unidade do produto principal,
    // quando ela não lista o próprio produto).
    const porComposicao = new Map<string, { qtd: number; custo: number; fat: number }>();
    for (const ped of validos) {
      for (const i of ped.itens) {
        if (!(i.composicao && i.composicao.length > 0)) continue;
        const fat = totalItemPedido(i);
        const subs = expandirComposicao([i], produtos);
        const pesoTotal = subs.reduce(
          (s, x) => s + x.qtd * (porId.get(x.produtoId)?.precoVenda || 0),
          0,
        );
        for (const x of subs) {
          const sp = porId.get(x.produtoId);
          const acc = porComposicao.get(x.produtoId) ?? { qtd: 0, custo: 0, fat: 0 };
          acc.qtd += x.qtd;
          if (sp) acc.custo += custoUnidades(sp, x.qtd);
          // Rateio do faturamento proporcional ao preço de venda de cada item
          // da composição; sem preços, divide igualmente.
          acc.fat +=
            pesoTotal > 0
              ? (fat * x.qtd * (sp?.precoVenda || 0)) / pesoTotal
              : fat / subs.length;
          porComposicao.set(x.produtoId, acc);
        }
      }
    }
    return produtos
      .map((p) => {
        const upf = unidPorFardo(p);
        let qtd = 0;
        let faturamento = 0;
        let custoVendido = 0;
        for (const ped of validos) {
          for (const i of ped.itens) {
            if (i.produtoId !== p.id) continue;
            if (i.composicao && i.composicao.length > 0) continue; // rateado acima
            qtd += i.qtd;
            faturamento += totalItemPedido(i);
            custoVendido +=
              i.embalagem === "fardo" && (i.quantidadeEmbalagens ?? 0) > 0
                ? (i.quantidadeEmbalagens ?? 0) *
                  (p.precoCustoFardo > 0
                    ? p.precoCustoFardo
                    : custoUnidades(p, unidPorFardo(p)))
                : custoUnidades(p, i.qtd);
          }
        }
        const giro = porComposicao.get(p.id);
        if (giro) {
          qtd += giro.qtd;
          faturamento += giro.fat;
          custoVendido += giro.custo;
        }
        faturamento = Math.round(faturamento * 100) / 100;
        custoVendido = Math.round(custoVendido * 100) / 100;
        const lucro = Math.round((faturamento - custoVendido) * 100) / 100;
        const repor = Math.max(0, (p.estoqueMinimo || 0) - (p.estoqueCheio || 0));
        return {
          id: p.id,
          nome: p.nome,
          upf,
          unidade: p.unidade,
          qtd,
          faturamento,
          lucro,
          margem: faturamento > 0 ? (lucro / faturamento) * 100 : 0,
          estoque: p.estoqueCheio || 0,
          minimo: p.estoqueMinimo || 0,
          repor,
          custoReposicao: custoUnidades(p, repor),
          // Reposição por giro: repor exatamente o que foi vendido no período.
          reporGiro: qtd,
          custoReposicaoGiro: custoUnidades(p, qtd),
        };
      })
      .sort((a, b) => b.qtd - a.qtd);
  }, [produtos, pedidos, faixa]);

  const totalUnidades = linhas.reduce((s, l) => s + l.qtd, 0);
  const totalLucro = linhas.reduce((s, l) => s + l.lucro, 0);
  const totalRepor = linhas.reduce((s, l) => s + l.repor, 0);
  const custoRepor = linhas.reduce((s, l) => s + l.custoReposicao, 0);
  const totalReporGiro = linhas.reduce((s, l) => s + l.reporGiro, 0);
  const custoReporGiro = linhas.reduce((s, l) => s + l.custoReposicaoGiro, 0);

  const exportar = () =>
    baixarCSV(
      "analise-produtos",
      [
        "Produto",
        "Un/Fardo",
        "Vendido (itens)",
        "Vendido (unidade cadastrada)",
        "Faturamento",
        "Lucro bruto",
        "Margem %",
        "Estoque atual",
        "Estoque mínimo",
        "Repor mínimo (unidade cadastrada)",
        "Custo reposição mínimo",
        "Repor giro (unidade cadastrada)",
        "Custo reposição giro",
      ],
      linhas.map((l) => [
        l.nome,
        l.upf,
        l.qtd,
        rotuloEstoque(l.qtd, l.upf, l.unidade),
        l.faturamento.toFixed(2),
        l.lucro.toFixed(2),
        l.margem.toFixed(2),
        l.estoque,
        l.minimo,
        rotuloEstoque(l.repor, l.upf, l.unidade),
        l.custoReposicao.toFixed(2),
        rotuloEstoque(l.reporGiro, l.upf, l.unidade),
        l.custoReposicaoGiro.toFixed(2),
      ]),
    );

  return (
    <div className="flex flex-col gap-4">
      <Card className="print:hidden">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Análise de produtos e reposição</CardTitle>
          <CardDescription>
            Giro, lucro bruto e necessidade de compra — período: {rotuloFaixa(faixa)}.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-end gap-3">
          <Button variant="outline" onClick={exportar}>
            <FileSpreadsheet className="size-4" /> Exportar CSV
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total vendido no período</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{totalUnidades} itens</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Lucro bruto total</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{brl(totalLucro)}</p>
          </CardContent>
        </Card>
        <Card className="border-warning/40 bg-warning/5">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Reposição por estoque mínimo</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{totalRepor} itens</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Custo estimado: {brl(custoRepor)}
            </p>
          </CardContent>
        </Card>
        <Card className="border-primary/40 bg-primary/5">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Reposição por giro de vendas</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{totalReporGiro} itens</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Custo estimado: {brl(custoReporGiro)}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  <TableHead className="text-center">Vendido</TableHead>
                  <TableHead className="text-right">Faturamento</TableHead>
                  <TableHead className="text-right">Lucro bruto</TableHead>
                  <TableHead className="text-right">Margem</TableHead>
                  <TableHead className="text-center">Estoque / mínimo</TableHead>
                  <TableHead className="text-center">Repor (mínimo)</TableHead>
                  <TableHead className="text-right">Custo (mínimo)</TableHead>
                  <TableHead className="text-center">Repor (giro)</TableHead>
                  <TableHead className="text-right">Custo (giro)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {linhas.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="font-medium">{l.nome}</TableCell>
                    <TableCell className="text-center tabular-nums">
                      {rotuloEstoque(l.qtd, l.upf, l.unidade)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{brl(l.faturamento)}</TableCell>
                    <TableCell className="text-right tabular-nums">{brl(l.lucro)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {l.margem.toFixed(1)}%
                    </TableCell>
                    <TableCell className="text-center tabular-nums text-muted-foreground">
                       {rotuloEstoque(l.estoque, l.upf, l.unidade)} / {rotuloEstoque(l.minimo, l.upf, l.unidade)}
                    </TableCell>
                    <TableCell
                      className={`text-center tabular-nums ${l.repor > 0 ? "font-semibold text-warning" : ""}`}
                    >
                      {rotuloEstoque(l.repor, l.upf, l.unidade)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {brl(l.custoReposicao)}
                    </TableCell>
                    <TableCell className="text-center tabular-nums">
                      {rotuloEstoque(l.reporGiro, l.upf, l.unidade)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {brl(l.custoReposicaoGiro)}
                    </TableCell>
                  </TableRow>
                ))}
                {linhas.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={10} className="py-8 text-center text-muted-foreground">
                      Nenhum produto cadastrado.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
