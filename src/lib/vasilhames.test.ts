import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { expandirComposicao, type Produto } from "@/lib/erp";
import { calcularChegadaCarga, movimentosEstoqueVenda, prepararAjustePatrimonio, saldoVasilhamesPedido, saldosNaFonte } from "@/lib/vasilhames";

const produtos = [
  { id: "agua", retornavel: true },
  { id: "vasilhame", retornavel: true },
] as unknown as Produto[];

describe("conferência física das vendas", () => {
  const agua = { id: "agua", retornavel: true, estoqueCheio: 226, estoqueVazio: 56 } as Produto;
  it("baixa as 158 águas, incluindo 3 completas, deixando 68 cheios", () => {
    const movimentos = movimentosEstoqueVenda([
      { produtoId: "agua", qtd: 155 },
      { produtoId: "agua", qtd: 3, modo: "completa" },
    ], 155, [agua]);
    assert.equal(226 + (movimentos[0]?.cheio ?? 0), 68);
  });
  it("soma os 155 vazios recolhidos aos 56 iniciais, deixando 211", () => {
    const movimentos = movimentosEstoqueVenda([{ produtoId: "agua", qtd: 158 }], 155, [agua]);
    assert.equal(56 + (movimentos[0]?.vazio ?? 0), 211);
  });
  it("a edição da venda 7337 de 1 para 2 exige mais uma baixa e mais um vazio", () => {
    const anterior = movimentosEstoqueVenda([{ produtoId: "agua", qtd: 1 }], 1, [agua])[0];
    const novo = movimentosEstoqueVenda([{ produtoId: "agua", qtd: 2 }], 2, [agua])[0];
    assert.equal((novo?.cheio ?? 0) - (anterior?.cheio ?? 0), -1);
    assert.equal((novo?.vazio ?? 0) - (anterior?.vazio ?? 0), 1);
  });
  it("devolução na venda completa também entra no estoque vazio sem gerar empréstimo", () => {
    assert.deepEqual(movimentosEstoqueVenda([{ produtoId: "agua", qtd: 3, modo: "completa" }], 2, [agua]),
      [{ produtoId: "agua", cheio: -3, vazio: 2, patrimonio: -3 }]);
  });
});

describe("quantidade da carga enviada à fonte", () => {
  it("preenche os 50 vazios enviados mesmo com chegadas antigas sem envio registrado", () => {
    assert.equal(saldosNaFonte([
      { produtoId: "agua", tipo: "entrada", qtd: 711, motivo: "Chegada de carga" },
      { produtoId: "agua", tipo: "retorno_sem_envase", qtd: 204, motivo: null },
      { produtoId: "agua", tipo: "envasado", qtd: 50, motivo: "Envio para envasadora (em trânsito)" },
    ])["agua"], 50);
  });
  it("compras de mercadoria e aportes cheios não descontam os 50 enviados à fonte", () => {
    assert.equal(saldosNaFonte([
      { produtoId: "agua", tipo: "envasado", qtd: 50, motivo: null },
      { produtoId: "agua", tipo: "entrada", qtd: 10, motivo: "Compra de mercadoria · Água Mineral 20L" },
      { produtoId: "agua", tipo: "entrada", qtd: 20, motivo: "Compra / Aporte de novos vasilhames cheios" },
      { produtoId: "agua", tipo: "entrada", qtd: 5, motivo: null, deltaPatrimonio: 5 },
    ])["agua"], 50);
  });
  it("desconta a chegada parcial dos 50 enviados e zera quando todos retornam", () => {
    const movimentos = [
      { produtoId: "agua", tipo: "envasado", qtd: 50, motivo: null },
      { produtoId: "agua", tipo: "entrada", qtd: 30, motivo: "Chegada de carga" },
    ];
    assert.equal(saldosNaFonte(movimentos)["agua"], 20);
    assert.equal(saldosNaFonte([...movimentos,
      { produtoId: "agua", tipo: "retorno_sem_envase", qtd: 18, motivo: null },
      { produtoId: "agua", tipo: "avaria_cheio", qtd: 2, motivo: "[Carga] Quebra na Fonte" },
    ])["agua"], 0);
  });
  it("usa os vazios enviados de cada produto, descontando os que já retornaram", () => {
    assert.deepEqual(saldosNaFonte([
      { produtoId: "agua", tipo: "envasado", qtd: 100, motivo: null },
      { produtoId: "agua", tipo: "entrada", qtd: 60, motivo: null },
      { produtoId: "agua", tipo: "retorno_sem_envase", qtd: 5, motivo: null },
      { produtoId: "agua", tipo: "avaria_cheio", qtd: 2, motivo: "[Carga] Quebra na Fonte" },
      { produtoId: "agua", tipo: "avaria_cheio", qtd: 7, motivo: "Quebra Interna no Depósito" },
      { produtoId: "outro", tipo: "envasado", qtd: 20, motivo: null },
    ]), { agua: 33, outro: 20 });
  });
  it("não usa vazios do depósito ou compras novas como carga enviada", () => {
    assert.deepEqual(saldosNaFonte([
      { produtoId: "agua", tipo: "recolhido", qtd: 80, motivo: null },
      { produtoId: "agua", tipo: "compra", qtd: 30, motivo: null },
    ]), { agua: 0 });
    assert.deepEqual(saldosNaFonte([]), {});
  });
});

describe("edição do patrimônio", () => {
  const produto = { id: "agua", retornavel: true, patrimonioCascos: 30, estoqueCheio: 12, estoqueVazio: 8 } as Produto;
  it("salva a quantidade absoluta sem modificar cheios ou vazios", () => {
    assert.deepEqual(prepararAjustePatrimonio(produto, 50), { patrimonio_cascos: 50 });
    assert.equal(produto.estoqueCheio, 12);
    assert.equal(produto.estoqueVazio, 8);
    assert.equal(produto.patrimonioCascos, 30);
  });
  it("permite zerar o patrimônio", () => {
    assert.deepEqual(prepararAjustePatrimonio(produto, 0), { patrimonio_cascos: 0 });
  });
  it("recusa quantidades negativas, fracionadas ou inválidas", () => {
    for (const quantidade of [-1, 1.5, NaN, Infinity, 2147483648]) {
      assert.throws(() => prepararAjustePatrimonio(produto, quantidade));
    }
  });
  it("não altera patrimônio de produtos não retornáveis", () => {
    assert.throws(() => prepararAjustePatrimonio({ ...produto, retornavel: false }, 50));
  });
});

describe("avarias na chegada da carga", () => {
  it("Quebra na Fonte reduz só patrimônio e não recebe os quebrados", () => {
    assert.deepEqual(calcularChegadaCarga(10, 2, 0, "Quebra na Fonte"), {
      recebidos: 8, quebraCarga: 2, quebraCheio: 0, deltaCheio: 0, deltaVazio: 0, deltaPatrimonio: -2,
    });
  });
  it("Quebra no Transporte/Carga reduz só patrimônio e não recebe os quebrados", () => {
    assert.deepEqual(calcularChegadaCarga(10, 2, 0, "Quebra no Transporte/Carga"), {
      recebidos: 8, quebraCarga: 2, quebraCheio: 0, deltaCheio: 0, deltaVazio: 0, deltaPatrimonio: -2,
    });
  });
  it("Quebra Interna no Depósito reduz patrimônio e cheios, sem abater carga na fonte", () => {
    assert.deepEqual(calcularChegadaCarga(10, 2, 0, "Quebra Interna no Depósito"), {
      recebidos: 10, quebraCarga: 0, quebraCheio: 2, deltaCheio: -2, deltaVazio: 0, deltaPatrimonio: -2,
    });
  });
  it("avaria sem carga na fonte não consome vazios nem cheios do depósito", () => {
    assert.deepEqual(calcularChegadaCarga(0, 2, 0, "Quebra na Fonte"), {
      recebidos: 0, quebraCarga: 0, quebraCheio: 0, deltaCheio: 0, deltaVazio: 0, deltaPatrimonio: -2,
    });
  });
  it("avaria interna sem carga dá baixa de cheios, nunca de vazios", () => {
    assert.deepEqual(calcularChegadaCarga(0, 2, 0, "Quebra Interna no Depósito"), {
      recebidos: 0, quebraCarga: 0, quebraCheio: 2, deltaCheio: -2, deltaVazio: 0, deltaPatrimonio: -2,
    });
  });
});

describe("saldo de vasilhames por modalidade", () => {
  it("venda completa (modalidade com casco pago) não gera empréstimo", () => {
    const itens = [
      { produtoId: "agua", qtd: 1, modo: "refil" as const, composicao: [{ produtoId: "vasilhame", qtd: 1 }] },
    ];
    assert.equal(saldoVasilhamesPedido(expandirComposicao(itens, produtos), 0), 0);
  });

  it("troca de refil sem devolução do vazio gera empréstimo", () => {
    const itens = [{ produtoId: "agua", qtd: 1, modo: "refil" as const, retornavel: true }];
    assert.equal(saldoVasilhamesPedido(expandirComposicao(itens, produtos), 0), 1);
  });

  it("troca de refil com vazio devolvido fica quitada", () => {
    const itens = [{ produtoId: "agua", qtd: 1, modo: "refil" as const, retornavel: true }];
    assert.equal(saldoVasilhamesPedido(expandirComposicao(itens, produtos), 1), 0);
  });

  it("devolução excedente em venda completa abate empréstimos antigos", () => {
    const itens = [
      { produtoId: "agua", qtd: 1, modo: "refil" as const, composicao: [{ produtoId: "vasilhame", qtd: 1 }] },
    ];
    assert.equal(saldoVasilhamesPedido(expandirComposicao(itens, produtos), 2), -2);
  });

  it("venda de casco avulso não gera empréstimo", () => {
    const itens = [{ produtoId: "vasilhame", qtd: 1, modo: "casco" as const, retornavel: true }];
    assert.equal(saldoVasilhamesPedido(expandirComposicao(itens, produtos), 0), 0);
  });
});
