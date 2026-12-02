import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { brl, rotuloQuantidadeProduto, type Produto } from "@/lib/erp";
import { indicadoresProdutosSubLoja, type RankingProdutoSubLoja } from "@/lib/sub-loja";

export function SubLojaProdutos({ produtos, ranking }: { produtos: Produto[]; ranking: RankingProdutoSubLoja[] }) {
  const linhas = useMemo(() => indicadoresProdutosSubLoja(produtos, ranking), [produtos, ranking]);
  if (linhas.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">Nenhum produto vinculado à Sub-Loja.</p>;
  return (
    <Table>
      <TableHeader><TableRow>
        <TableHead>Produto</TableHead><TableHead>Tipo</TableHead><TableHead className="text-right">Vendidos</TableHead>
        <TableHead className="text-right">Faturamento</TableHead><TableHead className="text-right">Custo (CMV)</TableHead>
        <TableHead className="text-right">Lucro bruto</TableHead><TableHead className="text-right">Margem</TableHead>
        <TableHead className="text-right">Estoque atual / mínimo</TableHead><TableHead className="text-right">A repor</TableHead>
        <TableHead className="text-right">Custo cadastrado</TableHead><TableHead className="text-right">Custo da reposição</TableHead>
      </TableRow></TableHeader>
      <TableBody>{linhas.map((linha) => <TableRow key={linha.produto.id}>
        <TableCell className="font-medium">{linha.produto.nome}</TableCell>
        <TableCell>{linha.produto.categoria || "—"}<span className="block text-xs text-muted-foreground">{linha.produto.unidade || "UN"}{linha.produto.retornavel ? " · Retornável" : ""}</span></TableCell>
        <TableCell className="text-right tabular-nums">{rotuloQuantidadeProduto(linha.vendidos, linha.produto)}</TableCell>
        <TableCell className="text-right tabular-nums">{brl(linha.faturamento)}</TableCell>
        <TableCell className="text-right tabular-nums text-muted-foreground">{brl(linha.cmv)}</TableCell>
        <TableCell className={`text-right tabular-nums font-medium ${linha.lucroBruto < 0 ? "text-destructive" : "text-success"}`}>{brl(linha.lucroBruto)}</TableCell>
        <TableCell className="text-right tabular-nums">{linha.margem === null ? "—" : `${linha.margem.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}</TableCell>
        <TableCell className="text-right tabular-nums">{rotuloQuantidadeProduto(linha.produto.estoqueCheio, linha.produto)}<span className="block text-xs text-muted-foreground">Mín.: {rotuloQuantidadeProduto(linha.produto.estoqueMinimo, linha.produto)}</span></TableCell>
        <TableCell className="text-right"><Badge variant={linha.repor > 0 ? "destructive" : "secondary"}>{rotuloQuantidadeProduto(linha.repor, linha.produto)}</Badge></TableCell>
        <TableCell className="text-right tabular-nums">{brl(linha.medida.custoPadrao)}<span className="block text-xs text-muted-foreground">por {linha.medida.rotulo.singular}</span></TableCell>
        <TableCell className="text-right tabular-nums">{brl(linha.custoReposicao)}</TableCell>
      </TableRow>)}</TableBody>
    </Table>
  );
}