import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { maisVendidos } from "@/lib/relatorios";
import type { ItemPedido, Pedido } from "@/lib/pedidos";
import type { Produto } from "@/lib/erp";

const produto = (id: string, nome: string, precoVenda: number): Produto => ({
  id, nome, precoVenda, categoria: "Teste", precoCusto: 0, estoqueMinimo: 0,
  retornavel: id === "agua", estoqueCheio: 100, estoqueVazio: 50,
  custoCasco: 0, custoEnvase: 0, unidadesPorFardo: 1, precoCustoFardo: 0,
  precoFardo: 0, margemDesejada: 0, precoVendaCasco: 0, descontoCompleta: 0,
  promoQtd: 0, promoPreco: 0, patrimonioCascos: 150,
});
const produtos = [produto("agua", "Água 20L", 12), produto("casco", "Vasilhame", 23)];
const completa: ItemPedido = {
  produtoId: "agua", nome: "Água 20L (Completo)", qtd: 3, precoUnit: 35,
  retornavel: true, modo: "refil",
  composicao: [{ produtoId: "agua", qtd: 1 }, { produtoId: "casco", qtd: 1 }],
};
const avulso: ItemPedido = {
  produtoId: "casco", nome: "Vasilhame", qtd: 2, precoUnit: 23, retornavel: false, modo: "refil",
};
const pedido = (itens: ItemPedido[], status: Pedido["status"] = "concluido"): Pedido => ({
  id: "p", numero: 1, clienteId: "", clienteNome: "Cliente", telefone: "",
  endereco: "", enderecoEntrega: "", bairro: "", itens, pagamentos: [], total: 151,
  pagamento: "PIX", pago: true, valorFiado: 0, desconto: 0, valesCredito: 0,
  valesResgatados: 0, vaziosRecolhidos: 0, entregador: "", status,
  criadoEm: "2026-11-30T15:00:00Z",
});

describe("Produtos mais vendidos — componentes de venda completa", () => {
  it("soma 3 cascos de vendas completas e 2 avulsos na mesma linha", () => {
    const ranking = maisVendidos([pedido([completa, avulso])], produtos);
    assert.equal(ranking.find((r) => r.produtoId === "casco")?.qtd, 5);
    assert.equal(ranking.find((r) => r.produtoId === "agua")?.qtd, 3);
    assert.equal(ranking.length, 2);
  });
  it("rateia R$ 35 em R$ 12 de água e R$ 23 de casco sem duplicar receita", () => {
    const ranking = maisVendidos([pedido([completa, avulso])], produtos);
    assert.equal(ranking.find((r) => r.produtoId === "casco")?.valor, 115);
    assert.equal(ranking.find((r) => r.produtoId === "agua")?.valor, 36);
    assert.equal(ranking.reduce((s, r) => s + r.valor, 0), 151);
  });
  it("respeita a quantidade de componentes e o pai implícito da baixa existente", () => {
    const item = { ...completa, composicao: [{ produtoId: "casco", qtd: 2 }] };
    const ranking = maisVendidos([pedido([item])], produtos);
    assert.equal(ranking.find((r) => r.produtoId === "casco")?.qtd, 6);
    assert.equal(ranking.find((r) => r.produtoId === "agua")?.qtd, 3);
    assert.equal(ranking.reduce((s, r) => s + r.valor, 0), 105);
  });
  it("exclui cancelamentos", () => {
    assert.deepEqual(maisVendidos([pedido([completa], "cancelado")], produtos), []);
  });
  it("preserva estoque, patrimônio e itens da venda", () => {
    const vendas = [pedido([completa, avulso])];
    const antes = JSON.stringify({ produtos, vendas });
    maisVendidos(vendas, produtos);
    assert.equal(JSON.stringify({ produtos, vendas }), antes);
    assert.equal(produtos[0]?.patrimonioCascos, 150);
    assert.equal(produtos[0]?.estoqueCheio, 100);
  });
  it("conserva os centavos em modalidade com preço diferente do catálogo", () => {
    const ranking = maisVendidos([pedido([{ ...completa, qtd: 1, precoUnit: 34.99 }])], produtos);
    assert.equal(ranking.reduce((s, r) => s + Math.round(r.valor * 100), 0), 3499);
  });
});