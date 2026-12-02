import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Produto } from "@/lib/erp";
import { indicadoresProdutosSubLoja, rankingProdutosSubLoja } from "@/lib/sub-loja";
import type { Pedido } from "@/lib/pedidos";

const produto: Produto = {
  id: "sub", nome: "Refrigerante", categoria: "Bebidas", subLoja: true,
  precoCusto: 2, precoVenda: 5, estoqueMinimo: 24, estoqueCheio: 10, estoqueVazio: 0,
  retornavel: false, custoCasco: 0, custoEnvase: 0, unidadesPorFardo: 12,
  unidade: "CX", precoCustoFardo: 20, precoFardo: 60, margemDesejada: 0,
  precoVendaCasco: 0, descontoCompleta: 0, promoQtd: 0, promoPreco: 0, patrimonioCascos: 0,
};
const faixa = { inicio: "2026-12-01", fim: "2026-12-31" };

describe("Produtos vinculados à Sub-Loja", () => {
  it("inclui os vinculados sem vendas e exclui os da loja principal", () => {
    const linhas = indicadoresProdutosSubLoja([produto, { ...produto, id: "principal", subLoja: false }], []);
    assert.equal(linhas.length, 1);
    assert.equal(linhas[0]?.vendidos, 0);
    assert.equal(linhas[0]?.faturamento, 0);
    assert.equal(linhas[0]?.lucroBruto, 0);
    assert.equal(linhas[0]?.margem, null);
  });
  it("repõe até o mínimo e calcula o custo por caixa mais unidades restantes", () => {
    const [linha] = indicadoresProdutosSubLoja([produto], []);
    assert.equal(linha?.repor, 14);
    assert.equal(linha?.custoReposicao, 24);
    assert.equal(linha?.medida.custoPadrao, 20);
    assert.equal(linha?.medida.rotulo.singular, "cx");
    assert.equal(indicadoresProdutosSubLoja([{ ...produto, estoqueCheio: 30 }], [])[0]?.repor, 0);
  });
  it("mantém faturamento descontado, CMV histórico, lucro e margem das vendas do período", () => {
    const pedido = {
      id: "venda", criadoEm: "2026-12-02T10:00:00Z", status: "concluido", pago: true, total: 18,
      itens: [
        { produtoId: "sub", nome: "Refrigerante", qtd: 2, precoUnit: 5, subLoja: true, cmv: 4, retornavel: false },
        { produtoId: "principal", nome: "Principal", qtd: 1, precoUnit: 10, subLoja: false, retornavel: false },
      ],
    } as Pedido;
    const ranking = rankingProdutosSubLoja(faixa, [pedido, { ...pedido, id: "cancelada", status: "cancelado" }, { ...pedido, id: "antiga", criadoEm: "2026-11-01T10:00:00Z" }], [produto]);
    const [linha] = indicadoresProdutosSubLoja([produto], ranking);
    assert.equal(linha?.vendidos, 2);
    assert.equal(linha?.faturamento, 9);
    assert.equal(linha?.cmv, 4);
    assert.equal(linha?.lucroBruto, 5);
    assert.equal(linha?.margem, 5 / 9 * 100);
  });
});