import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Produto } from "@/lib/erp";
import { indicadoresProdutosSubLoja, rankingProdutosSubLoja, type RankingProdutoSubLoja } from "@/lib/sub-loja";
import type { Pedido } from "@/lib/pedidos";

const produto: Produto = {
  id: "sub", nome: "Refrigerante", categoria: "Bebidas", subLoja: true,
  precoCusto: 2, precoVenda: 5, estoqueMinimo: 24, estoqueCheio: 10, estoqueVazio: 0,
  retornavel: false, custoCasco: 0, custoEnvase: 0, unidadesPorFardo: 12,
  unidade: "CX", precoCustoFardo: 20, precoFardo: 60, margemDesejada: 0,
  precoVendaCasco: 0, descontoCompleta: 0, promoQtd: 0, promoPreco: 0, patrimonioCascos: 0,
};
const faixa = { inicio: "2026-12-01", fim: "2026-12-31" };

const vendido = (quantidade: number): RankingProdutoSubLoja[] => [
  { produtoId: "sub", nome: produto.nome, quantidade, faturamento: quantidade * 5, cmv: quantidade * 2, lucro: quantidade * 3 },
];

describe("Produtos vinculados à Sub-Loja", () => {
  it("inclui os vinculados sem vendas e exclui os da loja principal", () => {
    const linhas = indicadoresProdutosSubLoja([produto, { ...produto, id: "principal", subLoja: false }], []);
    assert.equal(linhas.length, 1);
    assert.equal(linhas[0]?.vendidos, 0);
    assert.equal(linhas[0]?.faturamento, 0);
    assert.equal(linhas[0]?.lucroBruto, 0);
    assert.equal(linhas[0]?.margem, null);
    assert.equal(linhas[0]?.repor, 0);
    assert.equal(linhas[0]?.custoReposicao, 0);
  });
  it("repõe a quantidade vendida no período, em caixas mais unidades restantes", () => {
    const [linha] = indicadoresProdutosSubLoja([produto], vendido(14));
    assert.equal(linha?.repor, 14);
    assert.equal(linha?.custoReposicao, 24);
    assert.equal(linha?.medida.custoPadrao, 20);
    assert.equal(linha?.medida.rotulo.singular, "cx");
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
    assert.equal(linha?.repor, 2);
    assert.equal(linha?.custoReposicao, 4);
  });
  it("ignora o estoque mínimo cadastrado quando não houve vendas no período", () => {
    const [linha] = indicadoresProdutosSubLoja([{ ...produto, estoqueMinimo: 24, estoqueCheio: 10 }], []);
    assert.equal(linha?.repor, 0);
    assert.equal(linha?.custoReposicao, 0);
  });
  it("calcula reposição avulsa e caixas inteiras pelo custo de compra", () => {
    const avulso = indicadoresProdutosSubLoja(
      [{ ...produto, unidade: "UN", unidadesPorFardo: 1, precoCustoFardo: 0, precoCusto: 2.39 }],
      [{ produtoId: "sub", nome: produto.nome, quantidade: 5, faturamento: 25, cmv: 11.95, lucro: 13.05 }],
    )[0];
    assert.equal(avulso?.repor, 5);
    assert.equal(avulso?.custoReposicao, 11.95);
    const caixa = indicadoresProdutosSubLoja(
      [{ ...produto, precoCustoFardo: 34 }],
      [{ produtoId: "sub", nome: produto.nome, quantidade: 24, faturamento: 120, cmv: 68, lucro: 52 }],
    )[0];
    assert.equal(caixa?.repor, 24);
    assert.equal(caixa?.custoReposicao, 68);
  });
});
