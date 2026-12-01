import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { indicadorIeCliente, pendenciaIeCliente, type ClienteFiscal } from "@/lib/clientes";
import { dadosFiscaisDoCnpj, consultarCnpj } from "@/lib/cnpj";
import { EMITENTE_VAZIO, gerarXmlNota, pendenciasNota } from "@/lib/nota-fiscal";

const xmlDest = (fiscal: ClienteFiscal) => {
  const xml = gerarXmlNota({ modelo: "55", emitente: EMITENTE_VAZIO, linhas: [], subtotal: 0, desconto: 0, total: 0, destinatario: { nome: "Empresa", documento: "00000000000191", fiscal } });
  return xml.split("<dest>")[1]?.split("</dest>")[0] ?? "";
};

describe("indicador IE do cliente", () => {
  it("1 - Contribuinte ICMS exige IE e leva o número ao XML", () => {
    assert.ok(pendenciaIeCliente({ indicadorIe: "1" }));
    assert.ok(pendenciasNota(EMITENTE_VAZIO, [], "55", "00000000000191", { indicadorIe: "1" }).some((p) => p.includes("Estadual do destinatário")));
    assert.throws(() => xmlDest({ indicadorIe: "1" }), /Inscrição Estadual/);
    assert.equal(pendenciaIeCliente({ indicadorIe: "1", inscricaoEstadual: "123.456.789" }), null);
    assert.ok(xmlDest({ indicadorIe: "1", inscricaoEstadual: "123.456.789" }).includes("<indIEDest>1</indIEDest><IE>123456789</IE>"));
  });
  it("2 - Contribuinte Isento de IE não exige nem envia IE", () => {
    assert.equal(pendenciaIeCliente({ indicadorIe: "2" }), null);
    const xml = xmlDest({ indicadorIe: "2", inscricaoEstadual: "123" });
    assert.ok(xml.includes("<indIEDest>2</indIEDest>"));
    assert.equal(xml.includes("<IE>"), false);
  });
  it("9 - Não Contribuinte prevalece sobre IE legada e não exige IE", () => {
    assert.equal(pendenciaIeCliente({ indicadorIe: "9" }), null);
    assert.ok(xmlDest({ indicadorIe: "9", inscricaoEstadual: "123" }).includes("<indIEDest>9</indIEDest>"));
  });
  it("preserva os cadastros anteriores sem indicador explícito", () => {
    assert.equal(indicadorIeCliente({ inscricaoEstadual: "123456789" }), "1");
    assert.equal(indicadorIeCliente({ inscricaoEstadual: "ISENTO" }), "2");
    assert.equal(indicadorIeCliente({}), "9");
  });
});

describe("dados públicos do CNPJ", () => {
  it("preenche razão social, e-mail, IBGE e todos os campos do endereço separados", () => {
    assert.deepEqual(dadosFiscaisDoCnpj({ razao_social: "EMPRESA TESTE", email: "fiscal@empresa.test", codigo_municipio_ibge: 2927408, codigo_municipio: 3849, descricao_tipo_de_logradouro: "RUA", logradouro: "DAS FLORES", numero: "42", complemento: "SALA 3", bairro: "CENTRO", cep: "40000000", municipio: "SALVADOR", uf: "BA" }), {
      razaoSocial: "EMPRESA TESTE", email: "fiscal@empresa.test", codigoMunicipio: "2927408", logradouro: "RUA DAS FLORES", numero: "42", complemento: "SALA 3", bairro: "CENTRO", cep: "40000000", municipio: "SALVADOR", uf: "BA",
    });
  });
  it("rejeita CNPJ incompleto antes de consultar", async () => {
    await assert.rejects(() => consultarCnpj("123"), /14 dígitos/);
  });
  it("campos ausentes ou nulos não viram texto null ou undefined", () => {
    assert.equal(dadosFiscaisDoCnpj({ email: null, numero: 0 }).email, "");
    assert.equal(dadosFiscaisDoCnpj({ email: null, numero: 0 }).numero, "0");
  });
});