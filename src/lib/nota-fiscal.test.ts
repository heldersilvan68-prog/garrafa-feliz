import { it } from "node:test";
import assert from "node:assert/strict";
import { calcularNota } from "@/lib/nota-fiscal";
import type { Produto } from "@/lib/erp";

const p = { id: "a", nome: "Água", unidade: "UN", fiscal: { ncm: "22011000", cfop: "5102" } } as Produto;

it("subtotal soma itens e total desconta o desconto", () => {
  const n = calcularNota([{ produtoId: "a", qtd: 3, preco: 10 }], [p], 5);
  assert.equal(n.subtotal, 30);
  assert.equal(n.total, 25);
  assert.equal(n.linhas[0]!.ncm, "22011000");
});

it("desconto nunca deixa o total negativo", () => {
  assert.equal(calcularNota([{ produtoId: "a", qtd: 1, preco: 10 }], [p], 50).total, 0);
});
