/** Utilitários de relatórios: exportação (CSV / impressão) e rankings.
 *  Toda a lógica de período vive em @/lib/periodo (fonte única). */
import { totalItemPedido, type Pedido } from "@/lib/pedidos";
import { expandirComposicao, type Produto } from "@/lib/erp";

export {
  PERIODOS,
  faixaPeriodo,
  dentroFaixa,
  rotuloFaixa,
  type Faixa,
  type PeriodoId,
} from "@/lib/periodo";

/** Produtos mais vendidos no conjunto de pedidos. */
export function maisVendidos(pedidos: Pedido[], produtos: Produto[]) {
  const porId = new Map(produtos.map((produto) => [produto.id, produto]));
  const mapa = new Map<string, { produtoId: string; nome: string; qtd: number; valor: number }>();
  const somar = (produtoId: string, nome: string, qtd: number, valor: number) => {
    const chave = produtoId || nome;
    const atual = mapa.get(chave) ?? { produtoId, nome, qtd: 0, valor: 0 };
    atual.qtd += qtd;
    atual.valor += valor;
    mapa.set(chave, atual);
  };
  for (const p of pedidos) {
    if (p.status === "cancelado") continue;
    for (const i of p.itens) {
      if (!i.composicao?.length) {
        somar(i.produtoId, porId.get(i.produtoId)?.nome ?? i.nome, i.qtd, totalItemPedido(i));
        continue;
      }
      // Mesma expansão da baixa física, somente para leitura: inclui o casco
      // da venda completa sem contar novamente a linha da modalidade.
      const componentes = expandirComposicao([i], produtos);
      const pesos = componentes.map((componente) =>
        componente.qtd * Math.max(0, porId.get(componente.produtoId)?.precoVenda ?? 0),
      );
      const pesoTotal = pesos.reduce((soma, peso) => soma + peso, 0);
      const totalCentavos = Math.round(totalItemPedido(i) * 100);
      let restante = totalCentavos;
      componentes.forEach((componente, indice) => {
        const proporcao = pesoTotal > 0 ? (pesos[indice] ?? 0) / pesoTotal : 1 / componentes.length;
        const centavos = indice === componentes.length - 1
          ? restante
          : Math.min(restante, Math.round(totalCentavos * proporcao));
        restante -= centavos;
        somar(
          componente.produtoId,
          porId.get(componente.produtoId)?.nome ?? (componente.produtoId === i.produtoId ? i.nome : "Produto removido"),
          componente.qtd,
          centavos / 100,
        );
      });
    }
  }
  return [...mapa.values()]
    .map((linha) => ({ ...linha, valor: Math.round(linha.valor * 100) / 100 }))
    .sort((a, b) => b.qtd - a.qtd);
}

const escapar = (v: string | number) => {
  const s = String(v ?? "");
  return /[";\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

/** Gera e baixa um CSV compatível com Excel PT-BR (separador ";"). */
export function baixarCSV(nome: string, colunas: string[], linhas: (string | number)[][]) {
  const conteudo = [colunas, ...linhas].map((l) => l.map(escapar).join(";")).join("\r\n");
  const blob = new Blob([`\uFEFF${conteudo}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${nome}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Abre a caixa de impressão do navegador (permite salvar em PDF). */
export const imprimir = () => window.print();
