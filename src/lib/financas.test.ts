import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calcularMovimentoSessao } from "@/lib/financas";
import type { Caixa } from "@/lib/caixa";
import type { Pedido } from "@/lib/pedidos";
import type { Despesa } from "@/lib/despesas";

const em = "2026-12-01T18:00:00-03:00";
const caixa: Caixa = {
  id: "caixa", dia: "2026-12-01", trocoInicial: 0,
  abertoEm: "2026-12-01T08:00:00-03:00", fechadoEm: "2026-12-01T22:00:00-03:00", movimentos: [],
};
const pedido: Pedido = {
  id: "venda", numero: 1, clienteId: "", clienteNome: "Cliente padrão",
  telefone: "", enderecoEntrega: "", endereco: "", bairro: "", itens: [],
  pagamentos: [{ forma: "PIX", valor: 47 }], total: 47, pagamento: "PIX", pago: true,
  valorFiado: 0, desconto: 0, valesCredito: 0, valesResgatados: 0,
  vaziosRecolhidos: 0, entregador: "", status: "concluido", criadoEm: em,
};

describe("PIX esperado no fechamento", () => {
  it("confere R$ 40 na conta, não R$ 47 em vendas, após uma saída PIX de R$ 7", () => {
    const despesa: Despesa = {
      id: "saida", descricao: "Despesa PIX", categoria: "Outros", valor: 7,
      data: "2026-12-01", forma: "PIX", status: "Pago", criadoEm: em,
    };
    const movimento = calcularMovimentoSessao(caixa, [pedido], [despesa]);
    assert.equal(movimento.vendasPix, 47);
    assert.equal(movimento.entradaPix, 40);
    assert.equal(40 - movimento.entradaPix, 0);
  });
  it("inclui recebimentos PIX no valor a conferir sem aumentar as vendas", () => {
    const movimento = calcularMovimentoSessao({
      ...caixa,
      movimentos: [{ id: "recebimento", tipo: "recebimento", valor: 7, motivo: "Baixa de fiado (PIX)", em }],
    }, [{ ...pedido, pagamentos: [{ forma: "PIX", valor: 40 }], total: 40 }], []);
    assert.equal(movimento.vendasPix, 40);
    assert.equal(movimento.entradaPix, 47);
  });
});