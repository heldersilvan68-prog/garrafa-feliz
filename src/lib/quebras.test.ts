import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { lerAvaria, resumoQuebras } from "@/lib/quebras";
import { rotuloMovimentoVasilhame, faltantesPagosPendentes, lerFaltantes, notaFaltando, notaFaltantesEntregues, bonificacaoFonte, VALOR_AGUA_PADRAO, calcularChegadaCarga, calcularPagamentoCarga, perdaPadraoAvaria, type MovimentoVasilhame } from "@/lib/vasilhames";

describe("pagamento da carga com bonificação e boia", () => {
  it("a bonificação da fonte desconta do pagamento da carga", () => {
    // 50 enviados, 6 quebras na fonte: paga 44 × 7,24 = 318,56 e desconta 36 águas × 3,24 = 116,64.
    const p = calcularPagamentoCarga({ enviados: 50, custoEnvase: 7.24, avarias: [{ qtd: 6, motivo: "Quebra na Fonte" }], retornados: 0, bonificacao: 36, valorBonificacao: 3.24 });
    assert.equal(p.abatAvaria, 43.44);
    assert.equal(p.abatBonificacao, 116.64);
    assert.equal(p.valorFinal, 201.92);
  });
  it("2 garrafões quebrados na fonte bonificam 12 águas e descontam 38,88 do pagamento final", () => {
    assert.equal(bonificacaoFonte("Quebra na Fonte", 2), 12);
    const p = calcularPagamentoCarga({ enviados: 50, custoEnvase: 7.24, avarias: [{ qtd: 2, motivo: "Quebra na Fonte" }], retornados: 0, bonificacao: 12, valorBonificacao: VALOR_AGUA_PADRAO });
    assert.equal(p.abatBonificacao, 38.88);
    assert.equal(p.valorFinal, 308.64);
  });
  it("a bonificação nunca deixa o pagamento negativo", () => {
    const p = calcularPagamentoCarga({ enviados: 2, custoEnvase: 7.24, avarias: [{ qtd: 1, motivo: "Quebra na Fonte" }], retornados: 0, bonificacao: 6, valorBonificacao: 3.24 });
    assert.equal(p.abatBonificacao, 7.24);
    assert.equal(p.valorFinal, 0);
  });
  it("a boia não entra como cheio, sai do patrimônio e ainda paga a água de 3,24", () => {
    assert.deepEqual(calcularChegadaCarga(50, [{ qtd: 2, motivo: "Boia" }], 0),
      { recebidos: 48, quebraCarga: 2, quebraCheio: 0, deltaCheio: 0, deltaVazio: 0, deltaPatrimonio: -2 });
    const p = calcularPagamentoCarga({ enviados: 50, custoEnvase: 7.24, avarias: [{ qtd: 2, motivo: "Boia" }], retornados: 0 });
    assert.equal(p.aguaBoia, 6.48);
    // 48 × 7,24 + 2 × 3,24
    assert.equal(p.valorFinal, 354);
  });
  it("na boia o prejuízo sugerido continua sendo o garrafão (a água vai no pagamento da carga)", () => {
    assert.equal(perdaPadraoAvaria("Boia", 25, 7.24), 25);
  });
  it("sem carga não há pagamento de água de boia", () => {
    assert.equal(calcularPagamentoCarga({ enviados: 0, custoEnvase: 7.24, avarias: [{ qtd: 2, motivo: "Boia" }], retornados: 0 }).valorFinal, 0);
  });
});

const mov = (d: Partial<MovimentoVasilhame> & Pick<MovimentoVasilhame, "tipo" | "qtd">): MovimentoVasilhame =>
  ({ id: String(Math.random()), deltaCheio: 0, deltaVazio: 0, deltaPatrimonio: 0, em: "2026-12-10T12:00:00Z", ...d });

describe("controle de quebras", () => {
  it("lê motivo, responsável, bonificação e água paga do histórico", () => {
    assert.deepEqual(lerAvaria("[Carga] Quebra na Fonte · Saldos impactados: Patrimônio (Estoque Cheio preservado) · Bonificação da fonte: 36 água(s)/envase(s) · Desconto da bonificação: R$ 1.116,64"),
      { motivo: "Quebra na Fonte", naCarga: true, responsavel: "", bonificacao: 36, descontoBonificacao: 1116.64, aguaPaga: 0 });
    assert.equal(lerAvaria("Quebra por Funcionário (João Silva) · Saldos impactados: Patrimônio e Estoque Cheio").responsavel, "João Silva");
    assert.equal(lerAvaria("[Carga] Boia · Saldos impactados: Patrimônio · Água paga à fonte: R$ 6,48").aguaPaga, 6.48);
    assert.equal(lerAvaria("Caiu do caminhão").motivo, "Caiu do caminhão");
    assert.equal(lerAvaria(undefined).motivo, "Sem motivo informado");
  });
  it("reúne os motivos antigos de transporte e descarrego em Quebra na Carga", () => {
    assert.equal(lerAvaria("[Carga] Quebra no Transporte/Carga · Saldos impactados: Patrimônio").motivo, "Quebra na Carga");
    assert.equal(lerAvaria("[Carga] Quebra no Descarrego · Saldos impactados: Patrimônio").motivo, "Quebra na Carga");
    const r = resumoQuebras([
      mov({ tipo: "avaria_cheio", qtd: 2, valorTotal: 50, motivo: "[Carga] Quebra no Transporte/Carga" }),
      mov({ tipo: "avaria_cheio", qtd: 1, valorTotal: 25, motivo: "[Carga] Quebra no Descarrego" }),
    ]);
    assert.deepEqual(r.porMotivo.map((m) => [m.motivo, m.qtd, m.prejuizo]), [["Quebra na Carga", 3, 75]]);
  });
  it("soma quantidade e valor por motivo e os números das cargas do período", () => {
    const r = resumoQuebras([
      mov({ tipo: "entrada", qtd: 41, valorTotal: 186.68, motivo: "Chegada de carga · Água 20L (carga 50 · 9 quebra(s))" }),
      mov({ tipo: "avaria_cheio", qtd: 6, valorTotal: 150, motivo: "[Carga] Quebra na Fonte · Saldos impactados: Patrimônio · Bonificação da fonte: 36 água(s)/envase(s) · Desconto da bonificação: R$ 116,64" }),
      mov({ tipo: "avaria_cheio", qtd: 2, valorTotal: 50, motivo: "[Carga] Boia · Saldos impactados: Patrimônio · Água paga à fonte: R$ 6,48" }),
      mov({ tipo: "avaria_cheio", qtd: 1, valorTotal: 32.24, deltaCheio: -1, motivo: "Quebra por Funcionário (João) · Saldos impactados: Patrimônio e Estoque Cheio" }),
      mov({ tipo: "envasado", qtd: 50 }),
      mov({ tipo: "retorno_sem_envase", qtd: 3 }),
      mov({ tipo: "compra", qtd: 10, valorTotal: 250, deltaPatrimonio: 10 }),
      mov({ tipo: "entrada", qtd: 20, valorTotal: 400, motivo: "Compra de mercadoria" }),
    ]);
    assert.equal(r.quebrados, 9);
    assert.equal(r.prejuizo, 238.72);
    assert.equal(r.bonificacao, 36);
    assert.equal(r.descontoBonificacao, 116.64);
    assert.equal(r.aguaPagaBoia, 6.48);
    assert.deepEqual([r.cargas, r.cargaEnviada, r.cheiosRecebidos, r.pagoFonte], [1, 50, 41, 186.68]);
    assert.deepEqual([r.enviadosFonte, r.retornadosSemEnvase, r.novos, r.valorNovos], [50, 3, 10, 250]);
    assert.equal(r.percentualQuebraCarga, 16);
    assert.deepEqual(r.porMotivo.map((m) => [m.motivo, m.qtd, m.prejuizo]), [["Quebra na Fonte", 6, 150], ["Boia", 2, 56.48], ["Quebra por Funcionário", 1, 32.24]]);
    assert.deepEqual(r.porResponsavel, [{ nome: "João", qtd: 1, prejuizo: 32.24 }]);
  });
});

describe("cheios faltando na carga (ficaram com o frete)", () => {
  it("reduz a pendência a cada retorno, zera ao receber tudo e preserva o histórico", () => {
    const historico = [
      mov({ produtoId: "agua", tipo: "entrada", qtd: 38, motivo: `Chegada de carga (carga 50)${notaFaltando(12, true)}` }),
      mov({ produtoId: "agua", tipo: "entrada", qtd: 5, motivo: notaFaltantesEntregues(5) }),
      mov({ produtoId: "agua", tipo: "entrada", qtd: 7, motivo: notaFaltantesEntregues(7) }),
    ];
    const saldo = (n: number) => faltantesPagosPendentes(historico.slice(0, n).map(m => ({ ...m, produtoId: m.produtoId ?? null, motivo: m.motivo ?? null })));
    assert.deepEqual(saldo(1), { agua: 12 });
    assert.deepEqual(saldo(2), { agua: 7 });
    assert.deepEqual(saldo(3), { agua: 0 });
    assert.equal(resumoQuebras(historico).faltaram, 12);
    assert.equal(resumoQuebras(historico).faltantesEntregues, 12);
  });
  it("identifica retorno do frete e entrega mista sem renomear cargas normais", () => {
    assert.equal(rotuloMovimentoVasilhame(mov({ tipo: "entrada", qtd: 12, motivo: notaFaltantesEntregues(12) })), "Retorno do frete");
    assert.equal(rotuloMovimentoVasilhame(mov({ tipo: "entrada", qtd: 50, motivo: notaFaltantesEntregues(12) })), "Chegada de carga + retorno do frete");
    assert.equal(rotuloMovimentoVasilhame(mov({ tipo: "entrada", qtd: 50 })), "Chegada de carga cheia");
    assert.equal(rotuloMovimentoVasilhame(mov({ tipo: "envasado", qtd: 50 })), "Envase na fonte");
  });
  it("os faltantes não entram no estoque na chegada", () => {
    assert.equal(calcularChegadaCarga(50, [], 0, 3).recebidos, 47);
  });
  it("pagos junto com a carga: paga os 50 e não cobra de novo quando os 3 chegam", () => {
    assert.equal(calcularPagamentoCarga({ enviados: 50, custoEnvase: 7.24, avarias: [], retornados: 0, faltando: 3 }).valorFinal, 362);
    const depois = calcularPagamentoCarga({ enviados: 3, custoEnvase: 7.24, avarias: [], retornados: 0, faltantesEntregues: 3 });
    assert.equal(depois.abatEntregues, 21.72);
    assert.equal(depois.valorFinal, 0);
  });
  it("pagos só na entrega: desconta os 3 agora e cobra quando chegam", () => {
    assert.equal(calcularPagamentoCarga({ enviados: 50, custoEnvase: 7.24, avarias: [], retornados: 0, faltando: 3, faltandoPago: false }).valorFinal, 340.28);
    assert.equal(calcularPagamentoCarga({ enviados: 3, custoEnvase: 7.24, avarias: [], retornados: 0 }).valorFinal, 21.72);
  });
  it("controla os faltantes já pagos que ainda estão com o frete", () => {
    const chegada = (motivo: string) => ({ produtoId: "agua", tipo: "entrada", motivo });
    assert.deepEqual(lerFaltantes(`Chegada de carga${notaFaltando(3, true)}`), { faltaram: 3, pagos: 3, entregues: 0 });
    assert.deepEqual(lerFaltantes(`Chegada de carga${notaFaltando(2, false)}`), { faltaram: 2, pagos: 0, entregues: 0 });
    assert.deepEqual(faltantesPagosPendentes([chegada(`Chegada${notaFaltando(3, true)}`)]), { agua: 3 });
    assert.deepEqual(faltantesPagosPendentes([
      chegada(`Chegada${notaFaltando(3, true)}`),
      chegada(`Chegada${notaFaltantesEntregues(2)}`),
    ]), { agua: 1 });
    assert.deepEqual(faltantesPagosPendentes([
      chegada(`Chegada${notaFaltando(3, true)}`),
      chegada(`Chegada${notaFaltantesEntregues(3)}${notaFaltando(1, true)}`),
    ]), { agua: 1 });
  });
  it("o controle do período soma faltantes e entregas", () => {
    const r = resumoQuebras([
      mov({ tipo: "entrada", qtd: 47, motivo: `Chegada de carga · Água (carga 50)${notaFaltando(3, true)}` }),
      mov({ tipo: "entrada", qtd: 3, motivo: `Chegada de carga · Água (carga 3)${notaFaltantesEntregues(3)}` }),
    ]);
    assert.deepEqual([r.faltaram, r.faltantesEntregues, r.cheiosRecebidos], [3, 3, 50]);
  });
});
