import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { agruparVendas, indexarBuscaVendas, pesquisarVendas } from "@/lib/pedidos-listagem";
import type { Pedido } from "@/lib/pedidos";

const venda = (alteracoes: Partial<Pedido> = {}): Pedido => ({
  id: "venda-1", numero: 1210, clienteId: "cliente-1", clienteNome: "João Silva",
  telefone: "", endereco: "Rua São José", enderecoEntrega: "Avenida Vitória 10",
  bairro: "", itens: [], pagamentos: [{ forma: "PIX", valor: 12 }], total: 12,
  pagamento: "PIX", pago: true, valorFiado: 0, desconto: 0, valesCredito: 0,
  valesResgatados: 0, vaziosRecolhidos: 0, entregador: "Hélder", status: "concluido",
  criadoEm: "2026-11-30T15:00:00Z", ...alteracoes,
});

describe("Listagem otimizada de vendas", () => {
  it("mantém buscas por número, código, nome, entregador e ambos endereços sem acentos", () => {
    const pedidos = [venda()];
    const indice = indexarBuscaVendas(pedidos, new Map([["cliente-1", "77"]]));
    for (const termo of ["#1210", "77", "JOAO", "helder", "sao jose", "vitoria"]) {
      assert.equal(pesquisarVendas(pedidos, indice, termo)[0]?.id, "venda-1");
    }
    assert.equal(pesquisarVendas(pedidos, indice, "inexistente").length, 0);
    assert.equal(pesquisarVendas(pedidos, indice, " "), pedidos);
  });
  it("não duplica pedidos com parcelas de débito e crédito no mesmo grupo", () => {
    const grupos = agruparVendas([venda({ pagamentos: [
      { forma: "Débito", valor: 4 }, { forma: "Crédito", valor: 4 }, { forma: "PIX", valor: 4 },
    ] })]);
    assert.equal(grupos.formas.cartao.length, 1);
    assert.equal(grupos.formas.pix.length, 1);
    assert.equal(grupos.status.concluido.length, 1);
  });
  it("mantém cancelados na aba própria mas fora dos grupos de pagamento", () => {
    const grupos = agruparVendas([venda({ status: "cancelado" })]);
    assert.equal(grupos.status.cancelado.length, 1);
    assert.equal(grupos.formas.pix.length, 0);
  });
  it("preserva o fallback de pagamento dos pedidos antigos", () => {
    const grupos = agruparVendas([venda({ pagamentos: [], pagamento: "Fiado", pago: false })]);
    assert.equal(grupos.formas.fiado.length, 1);
  });
  it("indexa e filtra milhares de pedidos sem mudar dados ou omitir correspondências", () => {
    const pedidos = Array.from({ length: 5000 }, (_, i) => venda({ id: `v-${i}`, numero: i + 1 }));
    const antes = JSON.stringify(pedidos);
    const indice = indexarBuscaVendas(pedidos, new Map());
    const encontrados = pesquisarVendas(pedidos, indice, "joao");
    assert.equal(encontrados.length, 5000);
    assert.equal(agruparVendas(encontrados).status.concluido.length, 5000);
    assert.equal(JSON.stringify(pedidos), antes);
  });
});