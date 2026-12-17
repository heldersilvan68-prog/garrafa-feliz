import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { criarDetectorLeitor } from "./leitor-codigo";

function digitar(
  detector: ReturnType<typeof criarDetectorLeitor>,
  intervalo: number,
  bloqueado = false,
  capturarDigitos = true,
) {
  const digitos = [..."0123456789012"].map((tecla, i) =>
    detector.tecla(tecla, i * intervalo, bloqueado, capturarDigitos),
  );
  return {
    digitos,
    enter: detector.tecla("Enter", 13 * intervalo, bloqueado, capturarDigitos),
  };
}

describe("detecção automática de leitor no PDV", () => {
  it("reconhece dígitos rápidos seguidos de Enter e preserva zeros iniciais", () => {
    assert.deepEqual(digitar(criarDetectorLeitor(), 10).enter, { capturado: true, codigo: "0123456789012" });
  });
  it("não reconhece digitação lenta como scanner", () => {
    assert.deepEqual(digitar(criarDetectorLeitor(), 100).enter, { capturado: false });
  });
  it("não captura quando há um campo de texto ou número em uso", () => {
    assert.deepEqual(digitar(criarDetectorLeitor(), 10, true).enter, { capturado: false });
  });
  it("no Cliente vazio, preserva os dígitos e captura o Enter de uma leitura rápida", () => {
    const resultado = digitar(criarDetectorLeitor(), 10, false, false);
    assert.ok(resultado.digitos.every((r) => !r.capturado));
    assert.deepEqual(resultado.enter, { capturado: true, codigo: "0123456789012" });
  });
  it("no Cliente, não captura Enter de digitação lenta nem código curto", () => {
    assert.deepEqual(digitar(criarDetectorLeitor(), 100, false, false).enter, { capturado: false });
    const detector = criarDetectorLeitor();
    [..."123"].forEach((tecla, i) => {
      assert.deepEqual(detector.tecla(tecla, i * 10, false, false), { capturado: false });
    });
    assert.deepEqual(detector.tecla("Enter", 30, false, false), { capturado: false });
  });
  it("não adiciona nada antes do Enter e consome cada leitura somente uma vez", () => {
    const detector = criarDetectorLeitor();
    assert.deepEqual(detector.tecla("1", 0), { capturado: true });
    assert.deepEqual(detector.tecla("2", 10), { capturado: true });
    assert.deepEqual(detector.tecla("3", 20), { capturado: true });
    assert.deepEqual(detector.tecla("4", 30), { capturado: true });
    assert.deepEqual(detector.tecla("Enter", 40), { capturado: true, codigo: "1234" });
    assert.deepEqual(detector.tecla("Enter", 45), { capturado: false });
  });
  it("descarta sequências interrompidas e leituras curtas sem confirmar a venda", () => {
    const detector = criarDetectorLeitor();
    detector.tecla("1", 0);
    assert.deepEqual(detector.tecla("Enter", 10), { capturado: true });
    detector.tecla("1", 20);
    detector.tecla("a", 30);
    assert.deepEqual(detector.tecla("Enter", 40), { capturado: false });
  });
});