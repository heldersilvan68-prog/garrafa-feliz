import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Produto } from "@/lib/erp";
import { expandirComposicao } from "@/lib/erp";
import { totalItemPedido, type ItemPedido } from "@/lib/pedidos";
import { itemEditadoPedido, linhasEdicaoPedido } from "@/lib/pedido-edicao";

const produtos = [{ id: "agua", nome: "Água", precoVenda: 12, retornavel: true },
  { id: "casco", nome: "Casco", precoVenda: 23, retornavel: true }] as Produto[];
const agua: ItemPedido = { produtoId: "agua", nome: "Água", qtd: 1, precoUnit: 12, retornavel: true, modo: "refil" };
const completa: ItemPedido = { ...agua, nome: "Água (Completo)", precoUnit: 35, retornavel: false,
  composicao: [{ produtoId: "agua", qtd: 1 }, { produtoId: "casco", qtd: 1 }], subLoja: false };
const editar = (qtdAgua = 1, qtdCompleta = 1, precoAgua = "12", precoCompleta = "35") =>
  linhasEdicaoPedido([agua, completa], produtos).slice(0, 2).map((linha, idx) =>
    itemEditadoPedido(linha, idx === 0 ? qtdAgua : qtdCompleta, idx === 0 ? precoAgua : precoCompleta))
    .filter((i) => i.qtd > 0);

describe("edição independente de água e completa", () => {
  it("abre as duas linhas e mantém o total de 47", () => {
    const linhas = linhasEdicaoPedido([agua, completa], produtos);
    assert.notEqual(linhas[0]?.chave, linhas[1]?.chave);
    assert.deepEqual(editar().map((i) => i.nome), ["Água", "Água (Completo)"]);
    assert.equal(editar().reduce((s, i) => s + totalItemPedido(i), 0), 47);
  });
  it("remove só a completa e mantém água a 12 sem baixa de casco", () => {
    assert.equal(totalItemPedido(editar(1, 0)[0]!), 12);
    assert.deepEqual(expandirComposicao(editar(1, 0), produtos).map((i) => i.produtoId), ["agua"]);
  });
  it("remove só a água e preserva completa a 35 e sua composição", () => {
    const [item] = editar(0, 1);
    assert.equal(totalItemPedido(item!), 35);
    assert.deepEqual(item?.composicao, completa.composicao);
    assert.equal(item?.retornavel, false);
  });
  it("altera o preço da completa para 40 sem alterar água nem composição", () => {
    const itens = editar(1, 1, "12", "40");
    assert.equal(itens[0]?.precoUnit, 12);
    assert.equal(itens[1]?.precoUnit, 40);
    assert.deepEqual(itens[1]?.composicao, completa.composicao);
    assert.equal(itens.reduce((s, i) => s + totalItemPedido(i), 0), 52);
  });
  it("altera o preço e quantidade da água sem alterar completa", () => {
    const itens = editar(2, 1, "10", "35");
    assert.equal(totalItemPedido(itens[0]!), 20);
    assert.equal(totalItemPedido(itens[1]!), 35);
  });
  it("preserva linhas com mesmo produto e preços diferentes e produto sem cadastro atual", () => {
    const linhas = linhasEdicaoPedido([agua, { ...agua, precoUnit: 9 }, { ...completa, produtoId: "antigo", subLoja: true }], produtos);
    assert.equal(linhas.filter((l) => l.item.qtd > 0).length, 3);
    assert.equal(itemEditadoPedido(linhas[2]!, 2, "40").subLoja, true);
  });
  it("mantém o preço exato da caixa quando não há edição", () => {
    const item = { ...agua, embalagem: "fardo" as const, qtd: 12, precoUnit: 34 / 12, quantidadeEmbalagens: 1, precoEmbalagem: 34 };
    const [linha] = linhasEdicaoPedido([item], produtos);
    assert.equal(totalItemPedido(itemEditadoPedido(linha!, 12, String(item.precoUnit))), 34);
  });
});