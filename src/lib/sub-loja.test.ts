import { describe, it } from "node:test";
import assert from "node:assert/strict";
const expect = (actual: unknown) => ({
  toBe: (expected: unknown) => assert.equal(actual, expected),
});
import { analisarSubLoja, fluxoCaixaSubLoja, rankingProdutosSubLoja, calcularCmvItem, pedidosLojaPrincipal, type DespesaSubLoja } from "@/lib/sub-loja";
import type { Pedido } from "@/lib/pedidos";
import type { Produto } from "@/lib/erp";
import { dinheiroRecebido, unidadesRetornaveis } from "@/lib/caixa";

const produto = (id: string, subLoja: boolean, precoCusto = 4): Produto => ({
  id, nome: id, categoria: "Teste", precoCusto, precoVenda: 10,
  estoqueMinimo: 0, retornavel: false, estoqueCheio: 0, estoqueVazio: 0,
  custoCasco: 0, custoEnvase: 0, unidadesPorFardo: 1, precoCustoFardo: 0,
  precoFardo: 0, margemDesejada: 0, precoVendaCasco: 0, descontoCompleta: 0,
  promoQtd: 0, promoPreco: 0, patrimonioCascos: 0, subLoja,
});

function venda(overrides: Partial<Pedido> = {}): Pedido {
  return {
    id: "pedido-1", numero: 42, clienteId: "c1", clienteNome: "Maria",
    telefone: "", endereco: "", enderecoEntrega: "", bairro: "",
    itens: [
      { produtoId: "sub", nome: "Produto da Sub-Loja", qtd: 2, precoUnit: 20, retornavel: false, modo: "refil", subLoja: true, cmv: 10 },
      { produtoId: "principal", nome: "Produto principal", qtd: 1, precoUnit: 60, retornavel: false, modo: "refil", subLoja: false },
    ],
    pagamentos: [{ forma: "PIX", valor: 70 }, { forma: "Dinheiro", valor: 30 }],
    total: 100, pagamento: "PIX", pago: true, valorFiado: 0, desconto: 0,
    valesCredito: 0, valesResgatados: 0, vaziosRecolhidos: 0,
    entregador: "Balcão", status: "concluido", criadoEm: "2026-11-23T15:00:00Z",
    ...overrides,
  };
}

const faixa = { inicio: "2026-11-01", fim: "2026-11-30" };
const produtos = [produto("sub", true), produto("principal", false)];

describe("Sub-Loja", () => {
  it("rateia receita e cada pagamento somente pela participação dos itens da Sub-Loja", () => {
    const resumo = analisarSubLoja(faixa, [venda()], produtos, []);
    expect(resumo.faturamento).toBe(40);
    expect(resumo.pix).toBe(28);
    expect(resumo.dinheiro).toBe(12);
    expect(resumo.cmv).toBe(10);
    expect(resumo.lucroBruto).toBe(30);
    expect(resumo.linhas[0]?.produtos).toBe("2× Produto da Sub-Loja");
  });

  it("desconta somente despesas exclusivas do período no lucro líquido", () => {
    const despesas: DespesaSubLoja[] = [
      { id: "1", descricao: "Embalagens", categoria: "Insumos", valor: 8, data: "2026-11-23", pagamentos: [], criadoEm: "" },
      { id: "2", descricao: "Outro mês", categoria: "Insumos", valor: 100, data: "2026-10-23", pagamentos: [], criadoEm: "" },
    ];
    const resumo = analisarSubLoja(faixa, [venda()], produtos, despesas);
    expect(resumo.despesas).toBe(8);
    expect(resumo.lucroLiquido).toBe(22);
  });

  it("ignora vendas canceladas e preserva o vínculo histórico mesmo se o produto mudar", () => {
    const cancelada = venda({ id: "cancelada", status: "cancelado" });
    const resumo = analisarSubLoja(faixa, [cancelada], produtos, []);
    expect(resumo.faturamento).toBe(0);
    const historico = venda();
    historico.itens[0]!.subLoja = false;
    const alterado = analisarSubLoja(faixa, [historico], produtos, []);
    expect(alterado.faturamento).toBe(0);
  });

  it("calcula o CMV de uma modalidade pela composição completa", () => {
    const item = venda().itens[0]!;
    item.cmv = undefined;
    item.qtd = 2;
    item.composicao = [{ produtoId: "principal", qtd: 3 }];
    expect(calcularCmvItem(item, produtos)).toBe(32);
  });
  it("loja central recebe só a parte não Sub-Loja e pedidos só da Sub-Loja saem", () => {
    const [misto, ...resto] = pedidosLojaPrincipal([
      venda(),
      venda({ id: "p2", itens: [venda().itens[0]!] }),
    ], produtos);
    expect(resto.length).toBe(0);
    expect(misto?.total).toBe(60);
    expect(misto?.itens.length).toBe(1);
    expect(misto?.pagamentos[0]?.valor).toBe(42);
    expect(misto?.pagamentos[1]?.valor).toBe(18);
  });

  it("fluxo de caixa: entra a parte da Sub-Loja sem fiado/vale e sai cada forma da despesa", () => {
    const pedido = venda({ pagamentos: [{ forma: "PIX", valor: 50 }, { forma: "Fiado", valor: 50 }] });
    const despesas: DespesaSubLoja[] = [
      { id: "d", descricao: "Gelo", categoria: "Insumos", valor: 9, data: "2026-11-24", pagamentos: [{ forma: "PIX", valor: 5 }, { forma: "Dinheiro", valor: 4 }], criadoEm: "" },
    ];
    const fluxo = fluxoCaixaSubLoja(faixa, [pedido], produtos, despesas);
    expect(fluxo.entradas).toBe(20);
    expect(fluxo.saidas).toBe(9);
    expect(fluxo.saldo).toBe(11);
    expect(fluxo.porForma.find((f) => f.forma === "PIX")?.saldo).toBe(15);
    expect(fluxo.movimentos[0]?.saldo).toBe(11);
  });

  it("acerto do entregador exclui itens, valores e cheios da Sub-Loja em pedidos mistos", () => {
    const pedido = venda({ entregador: "Carlos" });
    pedido.itens = pedido.itens.map((item) => ({ ...item, retornavel: true }));
    const entregas = pedidosLojaPrincipal([pedido], produtos);
    expect(entregas.length).toBe(1);
    expect(entregas[0]?.itens[0]?.produtoId).toBe("principal");
    expect(entregas[0]?.total).toBe(60);
    expect(dinheiroRecebido(entregas)).toBe(18);
    expect(unidadesRetornaveis(entregas)).toBe(1);
    expect(entregas[0]?.pagamentos[0]?.valor).toBe(42);
  });

  it("acerto do entregador não conta entregas exclusivas da Sub-Loja", () => {
    const pedido = venda({ entregador: "Carlos" });
    pedido.itens = pedido.itens.filter((item) => item.subLoja);
    const entregas = pedidosLojaPrincipal([pedido], produtos);
    expect(entregas.length).toBe(0);
    expect(dinheiroRecebido(entregas)).toBe(0);
    expect(unidadesRetornaveis(entregas)).toBe(0);
  });

  it("acerto preserva a venda da loja principal após mudança do vínculo no cadastro", () => {
    const pedido = venda({ entregador: "Carlos", pagamento: "Fiado", pagamentos: [{ forma: "Fiado", valor: 100 }], valorFiado: 100, pago: false });
    const entregas = pedidosLojaPrincipal([pedido], [produto("sub", false), produto("principal", true)]);
    expect(entregas[0]?.itens[0]?.produtoId).toBe("principal");
    expect(entregas[0]?.total).toBe(60);
    expect(entregas[0]?.valorFiado).toBe(60);
  });

  it("ranking soma quantidade, faturamento e lucro só dos produtos da Sub-Loja", () => {
    const r = rankingProdutosSubLoja(faixa, [venda(), venda({ id: "p2", numero: 43 })], produtos);
    expect(r.length).toBe(1);
    expect(r[0]?.quantidade).toBe(4);
    expect(r[0]?.faturamento).toBe(80);
    expect(r[0]?.lucro).toBe(60);
  });
});
