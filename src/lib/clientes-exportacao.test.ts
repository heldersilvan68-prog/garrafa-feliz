import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { linhasClientesCsv } from "./clientes-exportacao";
import type { Cliente } from "./clientes";

const cliente: Cliente = {
  id: "cliente", codigo: "02", nome: "João", telefone: "11999999999",
  endereco: "Rua A, 10", bairro: "Centro", cadastradoEm: "2026-11-30",
  documento: "12345678901", consumoMedioDias: 7, ultimaCompra: "2026-11-30", historico: [],
};

describe("exportação de clientes", () => {
  it("exporta todos os clientes em ordem de código com seus dados cadastrados", () => {
    const linhas = linhasClientesCsv([{ ...cliente, codigo: "10" }, cliente]);
    assert.equal(linhas.length, 2);
    assert.deepEqual(linhas[0], ["02", "João", "11999999999", "Rua A, 10", "Centro", "2026-11-30", "12345678901", "", "", ""]);
    assert.equal(linhas[1]?.[0], "10");
  });
  it("neutraliza fórmulas provenientes de textos do cadastro", () => {
    assert.equal(linhasClientesCsv([{ ...cliente, nome: '=HYPERLINK("url")' }])[0]?.[1], '\'=HYPERLINK("url")');
  });
});