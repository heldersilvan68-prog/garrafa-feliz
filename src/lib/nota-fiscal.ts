import type { Produto } from "@/lib/erp";

export type ItemNota = { produtoId: string; qtd: number; preco: number };

export type LinhaNota = ItemNota & {
  nome: string; ncm: string; cfop: string; cstCsosn: string; unidade: string; total: number;
};

const arred = (v: number) => Math.round(v * 100) / 100;

/** Monta as linhas da nota com os dados fiscais do produto e calcula subtotal e total. */
export function calcularNota(itens: ItemNota[], produtos: Produto[], desconto = 0) {
  const linhas: LinhaNota[] = itens.flatMap((i) => {
    const p = produtos.find((x) => x.id === i.produtoId);
    if (!p || i.qtd <= 0) return [];
    const f = p.fiscal ?? {};
    return [{
      ...i, nome: p.nome, ncm: f.ncm ?? "", cfop: f.cfop ?? "", cstCsosn: f.cstCsosn ?? "",
      unidade: f.unidadeComercial || p.unidade || "UN", total: arred(i.qtd * i.preco),
    }];
  });
  const subtotal = arred(linhas.reduce((s, l) => s + l.total, 0));
  const desc = Math.min(Math.max(0, desconto), subtotal);
  return { linhas, subtotal, desconto: arred(desc), total: arred(subtotal - desc) };
}
