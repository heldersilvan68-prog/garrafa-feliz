import { expandirComposicao, type ItemComposicao, type Produto } from "@/lib/erp";

export type MovimentoEstoqueVenda = { produtoId: string; cheio: number; vazio: number; patrimonio: number };

/** Desired stock effects of a sale, independent of cached stock balances. */
export function movimentosEstoqueVenda(
  originais: Array<{ produtoId: string; qtd: number; modo?: ModoVenda; composicao?: ItemComposicao[] }>,
  vazios: number,
  produtos: Produto[],
): MovimentoEstoqueVenda[] {
  const itens = expandirComposicao(originais, produtos);
  const porId = new Map(produtos.map((p) => [p.id, p]));
  const acumulado = new Map<string, MovimentoEstoqueVenda>();
  let restantes = Math.max(0, vazios);
  let refis = itens.reduce((s, i) => s + (porId.get(i.produtoId)?.retornavel && (i.modo ?? "refil") === "refil" ? i.qtd : 0), 0);
  for (const i of itens) {
    const p = porId.get(i.produtoId);
    if (!p) throw new Error("Produto da venda não encontrado.");
    const modo = p.retornavel ? (i.modo ?? "refil") : "refil";
    const d = acumulado.get(p.id) ?? { produtoId: p.id, cheio: 0, vazio: 0, patrimonio: 0 };
    if (modo === "casco") { d.vazio -= i.qtd; d.patrimonio -= i.qtd; }
    else {
      d.cheio -= i.qtd;
      if (modo === "completa") d.patrimonio -= i.qtd;
      else if (p.retornavel && refis > 0) {
        const cota = Math.min(restantes, Math.round(i.qtd / refis * restantes));
        d.vazio += cota;
        restantes -= cota;
        refis -= i.qtd;
      }
    }
    acumulado.set(p.id, d);
  }
  // Actual returns are physical stock, even when the sale contains only complete units.
  if (restantes > 0) {
    const destino = itens.find((i) => porId.get(i.produtoId)?.retornavel);
    const d = destino ? acumulado.get(destino.produtoId) : undefined;
    if (!d) throw new Error("Selecione um produto retornável para registrar os vazios recolhidos.");
    d.vazio += restantes;
  }
  return [...acumulado.values()];
}

export type TipoMovVasilhame =
  | "recolhido"
  | "envasado"
  | "entrada"
  | "compra"
  | "avaria_cheio"
  | "avaria_vazio"
  | "retorno_sem_envase"
  | "venda_casco"
  | "venda_completa"
  | "devolucao_cliente"
  | "estorno";

export const LABEL_MOV: Record<TipoMovVasilhame, string> = {
  recolhido: "Vazios recolhidos na entrega",
  envasado: "Envase na fonte",
  entrada: "Chegada de carga cheia",
  compra: "Compra de novos vasilhames",
  avaria_cheio: "Avaria/Quebra (garrafão cheio)",
  avaria_vazio: "Avaria/Quebra (garrafão vazio)",
  retorno_sem_envase: "Retorno da fonte sem envasar",
  venda_casco: "Venda de casco avulso",
  venda_completa: "Venda completa (casco + refil)",
  devolucao_cliente: "Devolução de casco pelo cliente",
  estorno: "Estorno de venda cancelada",
};

export type MovimentoVasilhame = {
  id: string;
  produtoId?: string;
  clienteId?: string;
  pedidoId?: string;
  tipo: TipoMovVasilhame;
  qtd: number;
  motivo?: string;
  usuario?: string;
  deltaCheio: number;
  deltaVazio: number;
  deltaPatrimonio: number;
  /** Dados financeiros da compra (quando a entrada veio de uma nota/fornecedor). */
  custoUnitario?: number;
  valorTotal?: number;
  fornecedor?: string;
  formaPagamento?: string;
  /** Despesa/título gerado no financeiro. */
  despesaId?: string;
  em: string;
};

/** Saldo líquido de cascos de uma venda: positivo empresta, negativo devolve excedente. */
export function saldoVasilhamesPedido(
  itens: Array<{ qtd: number; retornavel: boolean; modo?: ModoVenda }>,
  vaziosRecolhidos: number,
) {
  const entregues = itens
    .filter((item) => item.retornavel && (item.modo ?? "refil") === "refil")
    .reduce((total, item) => total + item.qtd, 0);
  return entregues - Math.max(0, vaziosRecolhidos);
}

/** Formas de pagamento de uma compra de mercadoria. */
export const FORMAS_COMPRA = [
  "PIX",
  "Dinheiro",
  "Cartão",
  "Transferência Bancária",
  "Boleto / A Prazo",
] as const;

export type FormaCompra = (typeof FORMAS_COMPRA)[number];

export const aPrazo = (forma: string) => forma === "Boleto / A Prazo";

export const MOTIVOS_AVARIA = [
  "Quebra na Fonte",
  "Quebra na Carga",
  "Quebra Interna no Depósito",
  "Quebra por Funcionário",
  "Boia",
] as const;

export type MotivoAvaria = (typeof MOTIVOS_AVARIA)[number];

/**
 * Saldos afetados por motivo (o patrimônio sempre reduz):
 * - carga: o quebrado não entra como cheio e é abatido do envase pago à fonte;
 * - cheio: baixa um cheio do depósito, sem abatimento na fonte;
 * - patrimonio: só o ativo, sem mexer nos saldos físicos.
 */
export const IMPACTO_AVARIA: Record<MotivoAvaria, "carga" | "cheio" | "patrimonio"> = {
  "Quebra na Fonte": "carga",
  "Quebra na Carga": "carga",
  "Quebra Interna no Depósito": "cheio",
  "Quebra por Funcionário": "cheio",
  // Boia: chega quebrado na carga, não entra como cheio, mas a água ainda é paga à fonte.
  Boia: "carga",
};

export const MOTIVO_BOIA: MotivoAvaria = "Boia";
/** Valor só da água (sem frete e carrego): pago nas boias e descontado por água bonificada. */
export const VALOR_AGUA_PADRAO = 3.24;

/** A fonte bonifica envases grátis por garrafão quebrado nela. */
export const BONIFICACAO_POR_QUEBRA_NA_FONTE = 6;
export const MOTIVO_COM_FUNCIONARIO: MotivoAvaria = "Quebra por Funcionário";

export const bonificacaoFonte = (motivo: MotivoAvaria, qtd: number) =>
  motivo === "Quebra na Fonte" ? Math.max(0, Math.floor(qtd)) * BONIFICACAO_POR_QUEBRA_NA_FONTE : 0;

/**
 * Perda sugerida por garrafão: na carga (fonte ou transporte/descarrego) a água não é paga,
 * então o prejuízo é só o casco; no depósito perde-se o casco e a água já paga.
 */
export const perdaPadraoAvaria = (motivo: MotivoAvaria, custoCasco: number, custoEnvase: number) =>
  Math.round(((custoCasco || 0) + (IMPACTO_AVARIA[motivo] === "carga" ? 0 : custoEnvase || 0)) * 100) / 100;

/** Prefixo das avarias ocorridas na carga (saem do saldo em trânsito na fonte). */
export const PREFIXO_AVARIA_CARGA = "[Carga]";

/** Histórico cronológico: compras não consomem envios e retornos antigos não geram dívida para cargas futuras. */
export function saldosNaFonte(movimentos: Array<{ produtoId: string | null; tipo: string; qtd: number; motivo: string | null; deltaPatrimonio?: number }>) {
  const saldos: Record<string, number> = {};
  for (const m of movimentos) {
    if (!m.produtoId) continue;
    const compra = m.tipo === "entrada" && ((m.deltaPatrimonio ?? 0) > 0 || /^(Compra|Aporte)/i.test(m.motivo ?? ""));
    const delta = m.tipo === "envasado" ? m.qtd
      : (m.tipo === "entrada" && !compra) || m.tipo === "retorno_sem_envase" || (m.tipo === "avaria_cheio" && m.motivo?.startsWith(PREFIXO_AVARIA_CARGA)) ? -m.qtd : 0;
    saldos[m.produtoId] = Math.max(0, (saldos[m.produtoId] ?? 0) + delta);
  }
  return saldos;
}

/** Filtros do histórico de movimentações. */
export const FILTROS_HISTORICO: Record<"geral" | "cargas" | "rua", TipoMovVasilhame[] | null> = {
  geral: null,
  cargas: ["envasado", "entrada", "compra", "retorno_sem_envase", "avaria_cheio", "avaria_vazio"],
  rua: ["recolhido", "estorno", "devolucao_cliente", "venda_casco", "venda_completa"],
};

export type AvariaCarga = { qtd: number; motivo: MotivoAvaria };

const centavos = (n: number) => Math.round(n * 100) / 100;

/**
 * Valor pago à fonte: quebras na carga e retornos abatem o envase inteiro; a boia ainda paga
 * só a água; cada água bonificada desconta o valor combinado, sem deixar o total negativo.
 */
export function calcularPagamentoCarga(c: {
  enviados: number;
  custoEnvase: number;
  avarias: Array<AvariaCarga & { aguaPaga?: number }>;
  retornados: number;
  bonificacao?: number;
  valorBonificacao?: number;
  /** Cheios que ficaram com o frete nesta carga; por padrão já são pagos junto com ela. */
  faltando?: number;
  faltandoPago?: boolean;
  /** Faltantes de cargas anteriores, já pagos, entregues agora: não são cobrados de novo. */
  faltantesEntregues?: number;
}) {
  const custo = Math.max(0, c.custoEnvase || 0);
  const enviados = Math.max(0, Math.floor(c.enviados));
  const { quebraCarga } = calcularChegadaCarga(enviados, c.avarias, c.retornados);
  const retornados = enviados > 0 ? Math.max(0, Math.floor(c.retornados)) : 0;
  const totalEnvase = centavos(enviados * custo);
  const abatAvaria = centavos(quebraCarga * custo);
  const abatRetorno = centavos(retornados * custo);
  const aguaBoia = enviados > 0
    ? centavos(c.avarias.reduce((t, a) => t + (a.motivo === MOTIVO_BOIA ? Math.max(0, Math.floor(a.qtd)) * Math.min(custo, Math.max(0, a.aguaPaga ?? VALOR_AGUA_PADRAO)) : 0), 0))
    : 0;
  const faltando = enviados > 0 ? Math.max(0, Math.floor(c.faltando ?? 0)) : 0;
  const abatFaltando = c.faltandoPago === false ? centavos(faltando * custo) : 0;
  const abatEntregues = centavos(Math.min(enviados, Math.max(0, Math.floor(c.faltantesEntregues ?? 0))) * custo);
  const antesBonus = centavos(Math.max(0, totalEnvase - abatAvaria - abatRetorno - abatFaltando - abatEntregues + aguaBoia));
  const bonus = Math.max(0, Math.floor(c.bonificacao ?? 0));
  const abatBonificacao = Math.min(antesBonus, centavos(bonus * Math.max(0, c.valorBonificacao ?? 0)));
  return { totalEnvase, abatAvaria, abatRetorno, abatFaltando, abatEntregues, aguaBoia, abatBonificacao, valorFinal: centavos(antesBonus - abatBonificacao) };
}

/** Soma as avarias da carga separando perda em trânsito, quebra de cheios do depósito e baixa só do patrimônio. */
export function calcularChegadaCarga(enviados: number, avarias: AvariaCarga[], retornados: number, faltando = 0) {
  const carga = Math.max(0, Math.floor(enviados));
  const vaziosRetornados = carga > 0 ? Math.max(0, Math.floor(retornados)) : 0;
  let perdas = 0;
  let quebraCarga = 0;
  let quebraCheio = 0;
  for (const a of avarias) {
    const qtd = Math.max(0, Math.floor(a.qtd));
    perdas += qtd;
    const impacto = IMPACTO_AVARIA[a.motivo];
    if (impacto === "cheio") quebraCheio += qtd;
    else if (impacto === "carga" && carga > 0) quebraCarga += qtd;
  }
  // Cheios que ficaram com o frete não entram agora: seguem pendentes até serem entregues.
  const recebidos = carga > 0 ? carga - quebraCarga - vaziosRetornados - Math.max(0, Math.floor(faltando)) : 0;
  return { recebidos, quebraCarga, quebraCheio, deltaCheio: quebraCheio > 0 ? -quebraCheio : 0, deltaVazio: 0, deltaPatrimonio: perdas > 0 ? -perdas : 0 };
}

/** Textos gravados na chegada da carga para rastrear cheios que ficaram com o frete. */
export const notaFaltando = (qtd: number, pago: boolean) =>
  qtd > 0 ? ` · Faltaram com o frete: ${qtd} (${pago ? "já pagos" : "a pagar na entrega"})` : "";
export const notaFaltantesEntregues = (qtd: number) => (qtd > 0 ? ` · Faltantes entregues: ${qtd} (já pagos)` : "");

export const lerFaltantes = (motivo: string | null | undefined) => {
  const f = /Faltaram com o frete: (\d+) \((já pagos|a pagar na entrega)\)/.exec(motivo ?? "");
  return {
    faltaram: Number(f?.[1] ?? 0),
    pagos: f?.[2] === "já pagos" ? Number(f[1] ?? 0) : 0,
    entregues: Number(/Faltantes entregues: (\d+)/.exec(motivo ?? "")?.[1] ?? 0),
  };
};

/** Identifica entregas posteriores sem mudar o tipo persistido ou seus efeitos. */
export function rotuloMovimentoVasilhame(m: Pick<MovimentoVasilhame, "tipo" | "motivo" | "qtd">) {
  const entregues = lerFaltantes(m.motivo).entregues;
  if (m.tipo === "entrada" && entregues > 0) {
    return entregues >= m.qtd ? "Retorno do frete" : "Chegada de carga + retorno do frete";
  }
  return LABEL_MOV[m.tipo] ?? m.tipo;
}

/** Cheios já pagos que ainda estão com o frete, por produto (histórico em ordem cronológica). */
export function faltantesPagosPendentes(movimentos: Array<{ produtoId: string | null; tipo: string; motivo: string | null }>) {
  const saldos: Record<string, number> = {};
  for (const m of movimentos) {
    if (!m.produtoId || m.tipo !== "entrada") continue;
    const { pagos, entregues } = lerFaltantes(m.motivo);
    if (pagos || entregues) saldos[m.produtoId] = Math.max(0, (saldos[m.produtoId] ?? 0) - entregues) + pagos;
  }
  return saldos;
}

/** Modo de venda de um item retornável. */
export type ModoVenda = "refil" | "casco" | "completa";

export const LABEL_MODO: Record<ModoVenda, string> = {
  refil: "Troca de refil (devolve casco)",
  casco: "Venda de casco avulso",
  completa: "Venda completa (casco + água)",
};

export const retornaveis = (produtos: Produto[]) => produtos.filter((p) => p.retornavel);

/** Ajuste do ativo: nunca inclui os saldos físicos de cheios ou vazios. */
export function prepararAjustePatrimonio(produto: Produto, quantidade: number) {
  if (!produto.retornavel) throw new Error("Selecione um produto retornável.");
  if (!Number.isInteger(quantidade) || quantidade < 0 || quantidade > 2147483647) {
    throw new Error("Informe uma quantidade inteira de vasilhames, maior ou igual a zero.");
  }
  return { patrimonio_cascos: quantidade };
}

/** Métricas consolidadas dos vasilhames retornáveis. */
export function resumoVasilhames(produtos: Produto[], vasilhamesNaRua: number, emTransito: number = 0) {
  const lista = retornaveis(produtos);
  const cheios = lista.reduce((s, p) => s + p.estoqueCheio, 0);
  const vazios = lista.reduce((s, p) => s + p.estoqueVazio, 0);
  const custoEnvase = lista.reduce((s, p) => s + p.estoqueVazio * (p.custoEnvase || p.precoCusto || 0), 0);
  const valorVenda = lista.reduce((s, p) => s + p.estoqueCheio * p.precoVenda, 0);
  const valorCusto = lista.reduce((s, p) => s + p.estoqueCheio * p.precoCusto, 0);

  // Patrimônio é ativo imobilizado: vem do saldo fixo de cascos de cada produto,
  // nunca da soma dinâmica de cheios + vazios (que é só movimentação de estado).
  const patrimonioCascos = lista.reduce((s, p) => s + (p.patrimonioCascos || 0), 0);
  const patrimonioValor = lista.reduce(
    (s, p) => s + (p.patrimonioCascos || 0) * p.custoCasco,
    0,
  );

  return {
    cheios,
    vazios,
    naRua: vasilhamesNaRua,
    emTransito,
    // Patrimônio Total Fixo (ativo imobilizado), alterado só por compra,
    // avaria/perda e venda definitiva de casco.
    patrimonio: patrimonioCascos,
    patrimonioValor,
    custoEnvasePrevisto: custoEnvase,
    valorVenda,
    lucroProjetado: valorVenda - valorCusto,
  };
}

/** Métricas globais do estoque (todos os produtos). */
export function resumoEstoqueGeral(produtos: Produto[]) {
  const custo = produtos.reduce((s, p) => s + p.estoqueCheio * p.precoCusto, 0);
  const venda = produtos.reduce((s, p) => s + p.estoqueCheio * p.precoVenda, 0);
  const baixos = produtos.filter((p) => p.estoqueCheio <= p.estoqueMinimo);
  return { custo, venda, lucro: venda - custo, baixos };
}