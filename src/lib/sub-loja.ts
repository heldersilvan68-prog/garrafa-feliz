import { custoUnidades, expandirComposicao, getDadosMedidaProduto, type Produto } from "@/lib/erp";
import { dentroFaixa, type Faixa } from "@/lib/periodo";
import { pedidoRealizado } from "@/lib/desempenho";
import { totalItemPedido, type ItemPedido, type Pedido } from "@/lib/pedidos";

export type DespesaSubLoja = {
  id: string;
  descricao: string;
  valor: number;
  categoria: string;
  data: string;
  /** Formas usadas para pagar a despesa; a soma é igual ao valor. */
  pagamentos: PagamentoDespesaSubLoja[];
  criadoEm: string;
};

export type PagamentoDespesaSubLoja = { forma: string; valor: number };
export const FORMAS_DESPESA_SUB_LOJA = ["PIX", "Dinheiro", "Débito", "Crédito", "Boleto", "Transferência"] as const;

export type FechamentoSubLoja = {
  id: string;
  dia: string;
  faturamento: number;
  pix: number;
  dinheiro: number;
  debito: number;
  credito: number;
  fiado: number;
  vale: number;
  cmv: number;
  despesas: number;
  lucroBruto: number;
  lucroLiquido: number;
  pedidos: number;
  quantidadeItens: number;
  fechadoEm: string;
};

export type LinhaPedidoSubLoja = {
  pedidoId: string;
  numero: number;
  data: string;
  cliente: string;
  produtos: string;
  quantidade: number;
  valor: number;
};

export type ResumoSubLoja = {
  faturamento: number;
  pix: number;
  dinheiro: number;
  debito: number;
  credito: number;
  cartao: number;
  fiado: number;
  vale: number;
  cmv: number;
  despesas: number;
  lucroBruto: number;
  lucroLiquido: number;
  pedidos: number;
  quantidadeItens: number;
  linhas: LinhaPedidoSubLoja[];
};

const centavos = (valor: number) => Math.round((valor + Number.EPSILON) * 100) / 100;

/** Custo total preservado no item; vendas antigas sem snapshot usam o cadastro atual. */
export function calcularCmvItem(item: ItemPedido, produtos: Produto[]) {
  if (item.cmv !== undefined) return item.cmv;
  const porId = new Map(produtos.map((produto) => [produto.id, produto]));
  return centavos(
    expandirComposicao([item], produtos).reduce(
      (total, componente) =>
        total + (porId.get(componente.produtoId)?.precoCusto ?? 0) * componente.qtd,
      0,
    ),
  );
}

/** O vínculo salvo no item é histórico; o cadastro atual só serve como compatibilidade. */
export function itemPertenceSubLoja(item: ItemPedido, produtos: Produto[]) {
  return item.subLoja ?? produtos.find((produto) => produto.id === item.produtoId)?.subLoja ?? false;
}

/**
 * Consolida somente os itens marcados. Em pedidos mistos, receita e pagamentos
 * são rateados pela participação bruta desses itens, mantendo o total reconciliado.
 */
export function analisarSubLoja(
  faixa: Faixa,
  pedidos: Pedido[],
  produtos: Produto[],
  despesas: Pick<DespesaSubLoja, "data" | "valor">[],
): ResumoSubLoja {
  const acumulado = {
    faturamento: 0,
    pix: 0,
    dinheiro: 0,
    debito: 0,
    credito: 0,
    fiado: 0,
    vale: 0,
    cmv: 0,
    pedidos: 0,
    quantidadeItens: 0,
  };
  const linhas: LinhaPedidoSubLoja[] = [];

  for (const pedido of pedidos) {
    if (!pedidoRealizado(pedido) || !dentroFaixa(pedido.criadoEm, faixa)) continue;
    const brutoPedido = pedido.itens.reduce((total, item) => total + totalItemPedido(item), 0);
    if (brutoPedido <= 0) continue;
    const itens = pedido.itens.filter((item) => itemPertenceSubLoja(item, produtos));
    if (itens.length === 0) continue;
    const brutoSubLoja = itens.reduce((total, item) => total + totalItemPedido(item), 0);
    const proporcao = Math.min(1, Math.max(0, brutoSubLoja / brutoPedido));
    const valor = centavos(pedido.total * proporcao);
    acumulado.faturamento += valor;
    acumulado.cmv += itens.reduce((total, item) => total + calcularCmvItem(item, produtos), 0);
    acumulado.pedidos += 1;
    acumulado.quantidadeItens += itens.reduce((total, item) => total + item.qtd, 0);

    const pagamentos = pedido.pagamentos.length > 0
      ? pedido.pagamentos
      : [{ forma: pedido.pagamento, valor: pedido.total }];
    for (const pagamento of pagamentos) {
      const parcela = pagamento.valor * proporcao;
      if (pagamento.forma === "PIX") acumulado.pix += parcela;
      else if (pagamento.forma === "Dinheiro") acumulado.dinheiro += parcela;
      else if (pagamento.forma === "Débito") acumulado.debito += parcela;
      else if (pagamento.forma === "Crédito") acumulado.credito += parcela;
      else if (pagamento.forma === "Fiado") acumulado.fiado += parcela;
      else if (pagamento.forma === "Vale") acumulado.vale += parcela;
    }

    linhas.push({
      pedidoId: pedido.id,
      numero: pedido.numero,
      data: pedido.criadoEm,
      cliente: pedido.clienteNome || "Consumidor final",
      produtos: itens.map((item) => `${item.qtd}× ${item.nome}`).join(", "),
      quantidade: itens.reduce((total, item) => total + item.qtd, 0),
      valor,
    });
  }

  const totalDespesas = despesas
    .filter((despesa) => dentroFaixa(despesa.data, faixa))
    .reduce((total, despesa) => total + despesa.valor, 0);
  const faturamento = centavos(acumulado.faturamento);
  const cmv = centavos(acumulado.cmv);
  const totalDespesasCentavos = centavos(totalDespesas);
  const lucroBruto = centavos(faturamento - cmv);

  return {
    faturamento,
    pix: centavos(acumulado.pix),
    dinheiro: centavos(acumulado.dinheiro),
    debito: centavos(acumulado.debito),
    credito: centavos(acumulado.credito),
    cartao: centavos(acumulado.debito + acumulado.credito),
    fiado: centavos(acumulado.fiado),
    vale: centavos(acumulado.vale),
    cmv,
    despesas: totalDespesasCentavos,
    lucroBruto,
    lucroLiquido: centavos(lucroBruto - totalDespesasCentavos),
    pedidos: acumulado.pedidos,
    quantidadeItens: centavos(acumulado.quantidadeItens),
    linhas: linhas.sort((a, b) => b.data.localeCompare(a.data) || b.numero - a.numero),
  };
}

/**
 * Visão da loja central: remove os itens da Sub-Loja e reduz total e pagamentos
 * na mesma proporção usada pela aba Sub-Loja, para que as duas somem o pedido inteiro.
 * Pedidos só com itens da Sub-Loja saem da visão.
 */
export function pedidosLojaPrincipal(pedidos: Pedido[], produtos: Produto[]): Pedido[] {
  const resultado: Pedido[] = [];
  for (const pedido of pedidos) {
    const itensLoja = pedido.itens.filter((item) => !itemPertenceSubLoja(item, produtos));
    if (itensLoja.length === pedido.itens.length) {
      resultado.push(pedido);
      continue;
    }
    if (itensLoja.length === 0) continue;
    const bruto = pedido.itens.reduce((t, i) => t + totalItemPedido(i), 0);
    const brutoLoja = itensLoja.reduce((t, i) => t + totalItemPedido(i), 0);
    const fator = bruto > 0 ? Math.min(1, Math.max(0, brutoLoja / bruto)) : 1;
    const escala = (v: number) => centavos(v * fator);
    resultado.push({
      ...pedido,
      itens: itensLoja,
      total: escala(pedido.total),
      pagamentos: pedido.pagamentos.map((p) => ({ ...p, valor: escala(p.valor) })),
      valorFiado: escala(pedido.valorFiado),
      desconto: escala(pedido.desconto),
      ...(pedido.creditoUsado !== undefined ? { creditoUsado: escala(pedido.creditoUsado) } : {}),
    });
  }
  return resultado;
}

export type MovimentoCaixaSubLoja = {
  id: string;
  data: string;
  tipo: "entrada" | "saida";
  descricao: string;
  forma: string;
  valor: number;
  saldo: number;
};

export type FluxoCaixaSubLoja = {
  entradas: number;
  saidas: number;
  saldo: number;
  porForma: { forma: string; entradas: number; saidas: number; saldo: number }[];
  movimentos: MovimentoCaixaSubLoja[];
};

/** Formas de recebimento que não entram como dinheiro no caixa no momento da venda. */
const FORMAS_SEM_ENTRADA = new Set(["Fiado", "Vale"]);

/**
 * Fluxo de caixa interno: entradas são a parte da Sub-Loja dos pagamentos recebidos
 * (sem fiado e vale) e saídas são as despesas exclusivas, por forma de pagamento.
 */
export function fluxoCaixaSubLoja(
  faixa: Faixa,
  pedidos: Pedido[],
  produtos: Produto[],
  despesas: Pick<DespesaSubLoja, "id" | "data" | "valor" | "descricao" | "pagamentos" | "criadoEm">[],
): FluxoCaixaSubLoja {
  const brutos: Omit<MovimentoCaixaSubLoja, "saldo">[] = [];
  for (const pedido of pedidos) {
    if (!pedidoRealizado(pedido) || !dentroFaixa(pedido.criadoEm, faixa)) continue;
    const brutoPedido = pedido.itens.reduce((t, i) => t + totalItemPedido(i), 0);
    if (brutoPedido <= 0) continue;
    const brutoSub = pedido.itens
      .filter((i) => itemPertenceSubLoja(i, produtos))
      .reduce((t, i) => t + totalItemPedido(i), 0);
    if (brutoSub <= 0) continue;
    const proporcao = Math.min(1, brutoSub / brutoPedido);
    const pagamentos = pedido.pagamentos.length > 0
      ? pedido.pagamentos
      : [{ forma: pedido.pagamento, valor: pedido.total }];
    pagamentos.forEach((p, idx) => {
      if (FORMAS_SEM_ENTRADA.has(p.forma)) return;
      const valor = centavos(p.valor * proporcao);
      if (valor <= 0) return;
      brutos.push({ id: `${pedido.id}-${idx}`, data: pedido.criadoEm, tipo: "entrada", descricao: `Venda #${pedido.numero} · ${pedido.clienteNome || "Consumidor final"}`, forma: p.forma, valor });
    });
  }
  for (const d of despesas) {
    if (!dentroFaixa(d.data, faixa)) continue;
    const formas = d.pagamentos.length > 0 ? d.pagamentos : [{ forma: "Não informada", valor: d.valor }];
    formas.forEach((p, idx) => {
      if (p.valor <= 0) return;
      brutos.push({ id: `${d.id}-${idx}`, data: d.data, tipo: "saida", descricao: d.descricao, forma: p.forma, valor: centavos(p.valor) });
    });
  }
  brutos.sort((a, b) => a.data.slice(0, 10).localeCompare(b.data.slice(0, 10)) || a.data.localeCompare(b.data));
  let saldo = 0;
  const porForma = new Map<string, { entradas: number; saidas: number }>();
  const movimentos = brutos.map((m) => {
    saldo = centavos(saldo + (m.tipo === "entrada" ? m.valor : -m.valor));
    const f = porForma.get(m.forma) ?? { entradas: 0, saidas: 0 };
    if (m.tipo === "entrada") f.entradas += m.valor; else f.saidas += m.valor;
    porForma.set(m.forma, f);
    return { ...m, saldo };
  });
  const entradas = centavos(movimentos.filter((m) => m.tipo === "entrada").reduce((t, m) => t + m.valor, 0));
  const saidas = centavos(movimentos.filter((m) => m.tipo === "saida").reduce((t, m) => t + m.valor, 0));
  return {
    entradas,
    saidas,
    saldo: centavos(entradas - saidas),
    porForma: [...porForma].map(([forma, f]) => ({ forma, entradas: centavos(f.entradas), saidas: centavos(f.saidas), saldo: centavos(f.entradas - f.saidas) })).sort((a, b) => b.entradas - a.entradas),
    movimentos: movimentos.reverse(),
  };
}

export type RankingProdutoSubLoja = {
  produtoId: string;
  nome: string;
  quantidade: number;
  faturamento: number;
  cmv: number;
  lucro: number;
};

/** Catálogo vinculado atual, inclusive sem vendas; reposição usa o estoque mínimo em unidades internas. */
export function indicadoresProdutosSubLoja(produtos: Produto[], ranking: RankingProdutoSubLoja[]) {
  const porId = new Map(ranking.map((linha) => [linha.produtoId, linha]));
  return produtos.filter((produto) => produto.subLoja).map((produto) => {
    const resultado = porId.get(produto.id);
    const faturamento = resultado?.faturamento ?? 0;
    const lucroBruto = resultado?.lucro ?? 0;
    const repor = Math.max(0, produto.estoqueMinimo - produto.estoqueCheio);
    return {
      produto,
      vendidos: resultado?.quantidade ?? 0,
      faturamento,
      cmv: resultado?.cmv ?? 0,
      lucroBruto,
      margem: faturamento > 0 ? lucroBruto / faturamento * 100 : null,
      repor,
      custoReposicao: custoUnidades(produto, repor),
      medida: getDadosMedidaProduto(produto),
    };
  }).sort((a, b) => a.produto.nome.localeCompare(b.produto.nome, "pt-BR"));
}

/** Ranking por produto da Sub-Loja; faturamento segue o rateio do total do pedido (descontos incluídos). */
export function rankingProdutosSubLoja(faixa: Faixa, pedidos: Pedido[], produtos: Produto[]): RankingProdutoSubLoja[] {
  const mapa = new Map<string, RankingProdutoSubLoja>();
  for (const pedido of pedidos) {
    if (!pedidoRealizado(pedido) || !dentroFaixa(pedido.criadoEm, faixa)) continue;
    const bruto = pedido.itens.reduce((t, i) => t + totalItemPedido(i), 0);
    if (bruto <= 0) continue;
    const fator = pedido.total / bruto;
    for (const item of pedido.itens) {
      if (!itemPertenceSubLoja(item, produtos)) continue;
      const chave = item.produtoId || item.nome;
      const linha = mapa.get(chave) ?? { produtoId: chave, nome: produtos.find((p) => p.id === item.produtoId)?.nome ?? item.nome, quantidade: 0, faturamento: 0, cmv: 0, lucro: 0 };
      linha.quantidade += item.qtd;
      linha.faturamento += totalItemPedido(item) * fator;
      linha.cmv += calcularCmvItem(item, produtos);
      mapa.set(chave, linha);
    }
  }
  return [...mapa.values()]
    .map((l) => ({ ...l, quantidade: centavos(l.quantidade), faturamento: centavos(l.faturamento), cmv: centavos(l.cmv), lucro: centavos(l.faturamento - l.cmv) }))
    .sort((a, b) => b.quantidade - a.quantidade || b.faturamento - a.faturamento);
}
