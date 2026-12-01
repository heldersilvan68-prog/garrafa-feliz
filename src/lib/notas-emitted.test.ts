import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  mapearNotaEmitida,
  nomeArquivoNota,
  statusNotaDe,
  textoDeBuscaNota,
  type NotaRow,
} from "./notas-emitted";

const linha: NotaRow = {
  id: "n1",
  user_id: "u1",
  modelo: "65",
  numero: 12,
  serie: 1,
  destinatario_nome: "Maria Aparecida",
  destinatario_documento: "123.456.789-00",
  total: 45.5,
  status: "teste",
  xml: "<nfeProc/>",
  pedido_id: null,
  criado_em: "2026-11-30T12:00:00+00:00",
};

describe("notas emitidas", () => {
  it("mapeia a linha do banco para o registro da tela", () => {
    const nota = mapearNotaEmitida(linha);
    assert.equal(nota.modelo, "65");
    assert.equal(nota.numero, 12);
    assert.equal(nota.destinatarioNome, "Maria Aparecida");
    assert.equal(nota.total, 45.5);
    assert.equal(nota.status, "teste");
  });
  it("usa o mesmo nome de arquivo da tela de nota fiscal", () => {
    assert.equal(nomeArquivoNota({ modelo: "65", numero: 12 }), "NFCe-12-teste.xml");
    assert.equal(nomeArquivoNota({ modelo: "55", numero: 7 }), "NFe-7-teste.xml");
  });
  it("encontra a nota por número, nome e documento sem acentos", () => {
    const nota = mapearNotaEmitida(linha);
    assert.match(textoDeBuscaNota(nota), /#12/);
    assert.ok(textoDeBuscaNota(nota).includes("maria aparecida"));
    assert.ok(textoDeBuscaNota(nota).includes("12345678900"));
    assert.ok(textoDeBuscaNota(mapearNotaEmitida({ ...linha, destinatario_nome: "AQUÍLES" })).includes("aquiles"));
  });
  it("trata situação desconhecida ou vazia como em teste", () => {
    assert.equal(statusNotaDe("emitida"), "emitida");
    assert.equal(statusNotaDe("cancelada"), "cancelada");
    assert.equal(statusNotaDe("assinada"), "teste");
    assert.equal(statusNotaDe(null), "teste");
  });
});
