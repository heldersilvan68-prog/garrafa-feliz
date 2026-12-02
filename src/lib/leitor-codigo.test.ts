import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { criarDetectorLeitor } from "./leitor-codigo";

function digitar(detector: ReturnType<typeof criarDetectorLeitor>, intervalo: number, bloqueado = false) {
  [..."0123456789012"].forEach((tecla, i) => detector.tecla(tecla, i * intervalo, bloqueado));
  return detector.tecla("Enter", 13 * intervalo, bloqueado);
}

describe("detecção automática de leitor no PDV", () => {
  it("reconhece dígitos rápidos seguidos de Enter e preserva zeros iniciais", () => {
    assert.deepEqual(digitar(criarDetectorLeitor(), 10), { capturado: true, codigo: "0123456789012" });
  });
  it("não reconhece digitação lenta como scanner", () => {
    assert.deepEqual(digitar(criarDetectorLeitor(), 100), { capturado: false });
  });
  it("não captura quando há um campo de texto ou número em uso", () => {
    assert.deepEqual(digitar(criarDetectorLeitor(), 10, true), { capturado: false });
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