import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  classificarClientes,
  COLUNAS_CLIENTES_CSV,
  linhasClientesCsv,
} from "./clientes-exportacao";
import type { Cliente } from "./clientes";

const cliente: Cliente = {
  id: "cliente", codigo: "02", nome: "João", telefone: "11999999999",
  endereco: "Rua A, 10", bairro: "Centro", cadastradoEm: "2026-11-30",
  documento: "12345678901", consumoMedioDias: 7, ultimaCompra: "2026-11-30", historico: [],
};

// Hora fixa para a janela de 30 dias não depender do relógio de quem roda o teste.
const AGORA = new Date("2026-11-30T12:00:00").getTime();
const diasAtras = (n: number) => new Date(AGORA - n * 86_400_000).toISOString();
const pedido = (clienteId: string, criadoEm: string, status = "concluido") => ({
  clienteId, criadoEm, status,
});

describe("exportação de clientes", () => {
  it("exporta todos os clientes em ordem de código com seus dados cadastrados", () => {
    const linhas = linhasClientesCsv([{ ...cliente, codigo: "10" }, cliente]);
    assert.equal(linhas.length, 2);
    assert.deepEqual(linhas[0], ["02", "João", "", "11999999999", "Rua A, 10", "Centro", "2026-11-30", "12345678901", "", "", ""]);
    assert.equal(linhas[1]?.[0], "10");
  });
  it("neutraliza fórmulas provenientes de textos do cadastro", () => {
    assert.equal(linhasClientesCsv([{ ...cliente, nome: '=HYPERLINK("url")' }])[0]?.[1], '\'=HYPERLINK("url")');
  });
  it("grava a situação informada na coluna Situação", () => {
    const indice = COLUNAS_CLIENTES_CSV.indexOf("Situação");
    assert.ok(indice >= 0);
    const linhas = linhasClientesCsv([cliente], (c) => (c.id === "cliente" ? "ativo" : "inativo"));
    assert.equal(linhas[0]?.[indice], "Ativo");
  });
});

describe("situação dos clientes", () => {
  it("marca como ativo o cliente com pedido nos últimos 30 dias", () => {
    const { ativos, inativos } = classificarClientes([cliente], [pedido("cliente", diasAtras(5))], AGORA);
    assert.deepEqual(ativos.map((c) => c.id), ["cliente"]);
    assert.equal(inativos.length, 0);
  });
  it("ignora pedidos cancelados e marca como inativo quem não compra há mais de 30 dias", () => {
    const { ativos, inativos } = classificarClientes(
      [cliente],
      [pedido("cliente", diasAtras(1), "cancelado"), pedido("cliente", diasAtras(60))],
      AGORA,
    );
    assert.equal(ativos.length, 0);
    assert.deepEqual(inativos.map((c) => c.id), ["cliente"]);
  });
  it("considera ativo o cliente com compra recente no histórico", () => {
    const comHistorico: Cliente = {
      ...cliente,
      historico: [{ id: "c1", data: "2026-11-20", descricao: "Água 20L", valor: 45 }],
    };
    const { ativos } = classificarClientes([comHistorico], [], AGORA);
    assert.deepEqual(ativos.map((c) => c.id), ["cliente"]);
  });
});
