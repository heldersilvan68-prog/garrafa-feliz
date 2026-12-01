import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { itensNotaDoPedido, prepararNotaDoPedido, calcularNota } from "./nota-fiscal";
import type { Pedido } from "./pedidos";
import type { Cliente } from "./clientes";
import type { Produto } from "./erp";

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

const pedido = { clienteNome: "CLIENTE PADRÃO", itens: [{ produtoId: "a", nome: "Água", qtd: 3, precoUnit: 9.505, retornavel: false, modo: "refil" }], desconto: 2.5 } as Pedido;

describe("preparação automática da nota da venda", () => {
  it("CNPJ fiscal seleciona NF-e 55 e copia todos os dados da empresa", () => {
    const fiscal = { cnpj: "00.000.000/0001-91", razaoSocial: "EMPRESA SA", inscricaoEstadual: "123456", indicadorIe: "1" as const, email: "fiscal@empresa.test", codigoMunicipio: "2927408", logradouro: "Rua A", numero: "12", complemento: "Sala 2", bairro: "Centro", cep: "40000000", municipio: "Salvador", uf: "BA" };
    const resultado = prepararNotaDoPedido(pedido, { nome: "Nome fantasia", documento: "12345678900", fiscal } as Cliente);
    assert.equal(resultado.modelo, "55");
    assert.equal(resultado.nome, "EMPRESA SA");
    assert.equal(resultado.documento, "00.000.000/0001-91");
    assert.deepEqual(resultado.fiscal, fiscal);
  });
  it("CPF seleciona NFC-e 65 com nome e CPF, sem razão social de empresa", () => {
    const resultado = prepararNotaDoPedido(pedido, { nome: "Maria", documento: "12345678900", fiscal: { razaoSocial: "Não usar" } } as Cliente);
    assert.equal(resultado.modelo, "65");
    assert.equal(resultado.nome, "Maria");
    assert.equal(resultado.documento, "12345678900");
  });
  it("CLIENTE PADRÃO seleciona NFC-e 65 sem documento", () => {
    const resultado = prepararNotaDoPedido(pedido);
    assert.equal(resultado.modelo, "65");
    assert.equal(resultado.nome, "CLIENTE PADRÃO");
    assert.equal(resultado.documento, "");
  });
  it("preserva preço exato, quantidade, desconto e códigos fiscais cadastrados", () => {
    const preparada = prepararNotaDoPedido(pedido);
    assert.deepEqual(preparada.itens, [{ produtoId: "a", qtd: 3, preco: 9.505 }]);
    assert.equal(preparada.desconto, 2.5);
    const nota = calcularNota(preparada.itens, [{ id: "a", nome: "Água", fiscal: { ncm: "22011000", cfop: "5102", cstCsosn: "102" } } as Produto], preparada.desconto);
    assert.equal(nota.subtotal, 28.52);
    assert.equal(nota.total, 26.02);
    assert.equal(nota.linhas[0]?.ncm, "22011000");
    assert.equal(nota.linhas[0]?.cfop, "5102");
    assert.equal(nota.linhas[0]?.cstCsosn, "102");
  });
});
