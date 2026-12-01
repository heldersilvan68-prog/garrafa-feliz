import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { fiscalProdutoComPadrao } from "./erp";

describe("origem padrão no cadastro do produto", () => {
  it("usa 0 - Nacional para produto novo e origem vazia na edição", () => {
    assert.equal(fiscalProdutoComPadrao().origem, "0");
    assert.equal(fiscalProdutoComPadrao({}).origem, "0");
    assert.equal(fiscalProdutoComPadrao({ origem: "" }).origem, "0");
    assert.equal(fiscalProdutoComPadrao({ origem: "  " }).origem, "0");
  });

  it("preserva as origens importadas selecionadas e os demais dados fiscais", () => {
    for (const origem of ["0", "1", "2", "3", "4", "5", "6", "7", "8"]) {
      const fiscal = { origem, ncm: "22011000", cfop: "5102" };
      assert.deepEqual(fiscalProdutoComPadrao(fiscal), fiscal);
    }
    assert.deepEqual(fiscalProdutoComPadrao({ ncm: "22011000" }), { ncm: "22011000", origem: "0" });
  });
});