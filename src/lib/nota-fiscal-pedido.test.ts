import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { itensNotaDoPedido } from "./nota-fiscal";

describe("itensNotaDoPedido", () => {
  it("copia quantidade e preço de item avulso", () => {
    assert.deepEqual(itensNotaDoPedido([{ produtoId: "a", nome: "A", qtd: 3, precoUnit: 12, retornavel: false, modo: "troca" } as never]),
      [{ produtoId: "a", qtd: 3, preco: 12 }]);
  });
  it("usa fardos vendidos e preço do fardo", () => {
    assert.deepEqual(itensNotaDoPedido([{ produtoId: "b", nome: "B", qtd: 24, precoUnit: 1, embalagem: "fardo", quantidadeEmbalagens: 2, precoEmbalagem: 20, retornavel: false, modo: "troca" } as never]),
      [{ produtoId: "b", qtd: 2, preco: 20 }]);
  });
});
