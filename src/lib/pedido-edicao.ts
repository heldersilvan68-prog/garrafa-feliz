import type { Produto } from "@/lib/erp";
import type { ItemPedido } from "@/lib/pedidos";

export type LinhaEdicaoPedido = {
  chave: string;
  item: ItemPedido;
  produto?: Produto;
};

/** Cada linha histórica tem identidade própria, mesmo com o mesmo produto. */
export function linhasEdicaoPedido(itens: ItemPedido[], produtos: Produto[]): LinhaEdicaoPedido[] {
  const porId = new Map(produtos.map((p) => [p.id, p]));
  const presentes = new Set(itens.map((i) => i.produtoId));
  return [
    ...itens.map((item, indice) => ({
      chave: `item-${indice}`,
      item,
      produto: porId.get(item.produtoId),
    })),
    ...produtos.filter((p) => !presentes.has(p.id)).map((produto) => ({
      chave: `produto-${produto.id}`,
      produto,
      item: {
        produtoId: produto.id, nome: produto.nome, qtd: 0, precoUnit: produto.precoVenda,
        retornavel: produto.retornavel, modo: "refil" as const, subLoja: produto.subLoja ?? false,
      },
    })),
  ];
}

/** Edita quantidade e preço sem trocar composição, modo ou vínculo da linha. */
export function itemEditadoPedido(linha: LinhaEdicaoPedido, qtd: number, preco: string): ItemPedido {
  const original = linha.item;
  const precoUnit = Math.max(0, Number(preco) || 0);
  const embalagemInalterada = original.embalagem === "fardo" &&
    original.qtd === qtd && Math.abs(original.precoUnit - precoUnit) < 0.000001;
  return {
    ...original,
    qtd,
    precoUnit,
    embalagem: embalagemInalterada ? "fardo" : "un",
    quantidadeEmbalagens: embalagemInalterada ? original.quantidadeEmbalagens : undefined,
    precoEmbalagem: embalagemInalterada ? original.precoEmbalagem : undefined,
    rotuloEmbalagem: embalagemInalterada ? original.rotuloEmbalagem : undefined,
  };
}