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

import { gerarXmlNota, pendenciasNota, EMITENTE_VAZIO } from "@/lib/nota-fiscal";
it("XML leva modelo, NCM, CFOP e total; NF-e exige documento do destinatário", () => {
  const n = calcularNota([{ produtoId: "a", qtd: 2, preco: 10 }], [{ ...p, fiscal: { ncm: "22011000", cfop: "5102", cstCsosn: "102" } } as Produto]);
  const xml = gerarXmlNota({ modelo: "65", emitente: EMITENTE_VAZIO, ...n });
  assert.ok(xml.includes("<mod>65</mod>") && xml.includes("<NCM>22011000</NCM>") && xml.includes("<CFOP>5102</CFOP>") && xml.includes("<vNF>20.00</vNF>"));
  assert.ok(pendenciasNota(EMITENTE_VAZIO, n.linhas, "55", "").some((x) => x.includes("destinatário")));
  assert.ok(!pendenciasNota(EMITENTE_VAZIO, n.linhas, "65", "").some((x) => x.includes("destinatário")));
});
